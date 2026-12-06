process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-32-chars-min';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-key-32-chars-min';

const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../src/app');
const models = require('../src/models');
const { hashPassword } = require('../src/utils/hash');
const { signAccessToken } = require('../src/utils/tokens');
const { scanAttendanceCode, runMarkAbsentJob } = require('../src/services/attendance');
const { getKarachiDateString } = require('../src/utils/dates');

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Promise.all(Object.values(models).map((Model) => Model.init()));
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

afterEach(async () => {
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((c) => c.deleteMany({})));
});

async function createAdminToken() {
  const passwordHash = await hashPassword('Password123!');
  const user = await models.User.create({
    fullName: 'Gate Admin',
    email: 'gate@osqure.edu',
    passwordHash,
    role: 'admin',
    permissions: ['attendance', 'batches'],
    status: 'active',
  });
  return { user, token: signAccessToken(user) };
}

describe('Step 7: Attendance (scan, gate, markAbsent job, week view, correction)', () => {
  test('POST /attendance/scan marks student on first scan and returns Already marked on second scan', async () => {
    const { token } = await createAdminToken();
    await models.Setting.create({
      key: 'default',
      officialCheckIn: '23:50',
      graceMinutes: 9,
      offDays: ['Sun'],
    });

    await models.Student.create({
      rollNo: 'OSQ-1001',
      fullName: 'Hamza Rehman',
      parentName: 'Rehman Ali',
      phone: '03001234567',
      status: 'active',
    });

    await models.Student.create({
      rollNo: 'OSQ-1002',
      fullName: 'Frozen Student',
      parentName: 'Parent',
      phone: '03007654321',
      status: 'frozen',
    });

    const firstScan = await request(app)
      .post('/api/v1/attendance/scan')
      .set('Authorization', `Bearer ${token}`)
      .send({ code: 'osq-1001' });

    expect(firstScan.status).toBe(201);
    expect(firstScan.body.alreadyMarked).toBe(false);
    expect(firstScan.body.person.fullName).toBe('Hamza Rehman');
    expect(firstScan.body.status).toBe('present');
    expect(firstScan.body.todayCount).toBe(1);

    const secondScan = await request(app)
      .post('/api/v1/attendance/scan')
      .set('Authorization', `Bearer ${token}`)
      .send({ code: 'OSQ-1001' });

    expect(secondScan.status).toBe(200);
    expect(secondScan.body.alreadyMarked).toBe(true);
    expect(secondScan.body.message).toMatch(/Already marked at \d{2}:\d{2}/);

    const frozenScan = await request(app)
      .post('/api/v1/attendance/scan')
      .set('Authorization', `Bearer ${token}`)
      .send({ code: 'OSQ-1002' });
    expect(frozenScan.status).toBe(400);

    const missingScan = await request(app)
      .post('/api/v1/attendance/scan')
      .set('Authorization', `Bearer ${token}`)
      .send({ code: 'NO-SUCH-ID' });
    expect(missingScan.status).toBe(404);

    const scanAudit = await models.AuditLog.findOne({ action: 'ATTENDANCE_SCANNED' });
    expect(scanAudit).toBeNull();
  });

  test('scanAttendanceCode marks late after officialCheckIn + graceMinutes and supports teachers', async () => {
    await models.Setting.create({
      key: 'default',
      officialCheckIn: '09:00',
      graceMinutes: 10,
      offDays: ['Sun'],
    });

    const user = await models.User.create({
      fullName: 'Teacher Sara',
      email: 'sara@osqure.edu',
      passwordHash: 'hash',
      role: 'teacher',
      permissions: ['attendance'],
    });
    await models.Teacher.create({
      userId: user._id,
      employeeId: 'OSQ-T-001',
      fullName: 'Teacher Sara',
      phone: '03001112233',
      monthlySalary: 50000,
      status: 'active',
    });

    // 09:20 Asia/Karachi = 04:20 UTC
    const lateTime = new Date('2026-12-03T04:20:00Z');
    const result = await scanAttendanceCode({ code: 'OSQ-T-001', now: lateTime });
    expect(result.status).toBe('late');
    expect(result.person.personType).toBe('teacher');
  });

  test('runMarkAbsentJob marks missing active students/teachers absent without overwriting and skips offDays', async () => {
    await models.Setting.create({
      key: 'default',
      offDays: ['Sun'],
    });

    const course = await models.Course.create({ name: 'ICS', monthlyFee: 6000 });
    // 2026-12-03 is Thu
    const batch = await models.Batch.create({
      name: 'Morning',
      courseId: course._id,
      days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
      status: 'active',
    });

    const sPresent = await models.Student.create({
      rollNo: 'S-1',
      fullName: 'Present Student',
      parentName: 'Parent 1',
      phone: '03000000001',
      status: 'active',
    });
    const sAbsent = await models.Student.create({
      rollNo: 'S-2',
      fullName: 'Absent Student',
      parentName: 'Parent 2',
      phone: '03000000002',
      status: 'active',
    });

    await models.Enrollment.create({
      studentId: sPresent._id,
      batchId: batch._id,
      feeAmount: 6000,
      status: 'active',
    });
    await models.Enrollment.create({
      studentId: sAbsent._id,
      batchId: batch._id,
      feeAmount: 6000,
      status: 'active',
    });

    const thursday = new Date('2026-12-03T18:00:00Z'); // 23:00 PKT
    const thuStr = getKarachiDateString(thursday);
    await models.Attendance.create({
      personType: 'student',
      personId: sPresent._id,
      date: thuStr,
      status: 'present',
      source: 'scanner',
    });

    const job1 = await runMarkAbsentJob(thursday);
    expect(job1.skipped).toBe(false);
    expect(job1.markedCount).toBe(1);

    // Running again is idempotent
    const job2 = await runMarkAbsentJob(thursday);
    expect(job2.markedCount).toBe(0);

    const presentRec = await models.Attendance.findOne({ personId: sPresent._id, date: thuStr });
    const absentRec = await models.Attendance.findOne({ personId: sAbsent._id, date: thuStr });
    expect(presentRec.status).toBe('present');
    expect(absentRec.status).toBe('absent');

    // Sunday (2026-12-06) must be skipped
    const sundayRes = await runMarkAbsentJob(new Date('2026-12-06T18:00:00Z'));
    expect(sundayRes.skipped).toBe(true);
    expect(sundayRes.reason).toBe('OFF_DAY');
  });

  test('GET /attendance, GET /attendance/week, and PATCH /attendance/:id correction with audit log', async () => {
    const { token } = await createAdminToken();
    const student = await models.Student.create({
      rollNo: 'OSQ-900',
      fullName: 'Zainab Tariq',
      parentName: 'Tariq',
      phone: '03005556677',
      status: 'active',
    });

    const rec = await models.Attendance.create({
      personType: 'student',
      personId: student._id,
      date: '2026-12-03',
      status: 'absent',
      source: 'manual',
    });

    const listRes = await request(app)
      .get('/api/v1/attendance?date=2026-12-03&type=student')
      .set('Authorization', `Bearer ${token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.items).toHaveLength(1);
    expect(listRes.body.items[0].person.fullName).toBe('Zainab Tariq');

    const weekRes = await request(app)
      .get('/api/v1/attendance/week?date=2026-12-03&type=student')
      .set('Authorization', `Bearer ${token}`);
    expect(weekRes.status).toBe(200);
    expect(weekRes.body.days).toHaveLength(7);
    expect(weekRes.body.totals.absent).toBe(1);

    const patchRes = await request(app)
      .patch(`/api/v1/attendance/${rec._id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'leave', correctionReason: 'Medical leave note submitted' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.record.status).toBe('leave');

    const audit = await models.AuditLog.findOne({ action: 'ATTENDANCE_CORRECTED' });
    expect(audit).toBeTruthy();
  });
});
