process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-32-chars-min';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-key-32-chars-min';
process.env.CNIC_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../src/app');
const models = require('../src/models');
const { hashPassword } = require('../src/utils/hash');
const { signAccessToken } = require('../src/utils/tokens');
const { decryptCnic } = require('../src/utils/crypto');
const { importStudentsFromCsv } = require('../src/scripts/importStudents');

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

async function createActor({ role = 'admin', permissions = ['*'], email = 'owner@osqure.edu' } = {}) {
  const passwordHash = await hashPassword('Password123!');
  const user = await models.User.create({
    fullName: `${role} user`,
    email,
    passwordHash,
    role,
    permissions,
    status: 'active',
  });
  return { user, token: signAccessToken(user) };
}

describe('Step 4: Users, Settings, Students, Teachers, Courses, Batches, Enrollments & Import', () => {
  test('Users CRUD: create with default teacher permissions, update permissions, admin reset password', async () => {
    const { token } = await createActor();

    const createTeacher = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${token}`)
      .send({
        fullName: 'Sir Kamran',
        email: 'kamran@osqure.edu',
        password: 'Password123!',
        role: 'teacher',
      });
    expect(createTeacher.status).toBe(201);
    expect(createTeacher.body.user.permissions).toEqual(['attendance', 'batches']);

    const userId = createTeacher.body.user._id;
    const patchRes = await request(app)
      .patch(`/api/v1/users/${userId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ permissions: ['attendance', 'batches', 'announcements'] });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.user.permissions).toContain('announcements');

    const resetRes = await request(app)
      .post(`/api/v1/users/${userId}/reset-password`)
      .set('Authorization', `Bearer ${token}`)
      .send({ newPassword: 'NewPassword123!' });
    expect(resetRes.status).toBe(200);

    const updatedUser = await models.User.findById(userId);
    expect(updatedUser.mustChangePassword).toBe(true);
  });

  test('Settings GET/PATCH and Students next-roll-no + CRUD + duplicate rollNo rejection', async () => {
    const { token } = await createActor();

    const patchSettings = await request(app)
      .patch('/api/v1/settings')
      .set('Authorization', `Bearer ${token}`)
      .send({
        rollNoPrefix: '2026-',
        nextRollNo: 500,
        dueDay: 10,
        lateFine: { type: 'flat', amount: 500 },
      });
    expect(patchSettings.status).toBe(200);
    expect(patchSettings.body.settings.rollNoPrefix).toBe('2026-');
    expect(patchSettings.body.settings.nextRollNo).toBe(500);

    const nextRoll = await request(app)
      .get('/api/v1/students/next-roll-no')
      .set('Authorization', `Bearer ${token}`);
    expect(nextRoll.status).toBe(200);
    expect(nextRoll.body.rollNo).toBe('2026-0500');

    const createStudent = await request(app)
      .post('/api/v1/students')
      .set('Authorization', `Bearer ${token}`)
      .send({
        fullName: 'Ayesha Khan',
        parentName: 'Imran Khan',
        phone: '03001112233',
        gender: 'female',
      });
    expect(createStudent.status).toBe(201);
    expect(createStudent.body.student.rollNo).toBe('2026-0500');
    expect(createStudent.body.student.parentName).toBe('Imran Khan');

    // Manual rollNo clash (case-insensitive) must be rejected
    const dupStudent = await request(app)
      .post('/api/v1/students')
      .set('Authorization', `Bearer ${token}`)
      .send({
        rollNo: '2026-0500',
        fullName: 'Another Student',
        parentName: 'Some Parent',
        phone: '03009998877',
      });
    expect(dupStudent.status).toBe(409);

    const listRes = await request(app)
      .get('/api/v1/students?q=Ayesha')
      .set('Authorization', `Bearer ${token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.items).toHaveLength(1);
  });

  test('Teachers CRUD encrypts CNIC with AES-256-GCM and exposes only cnicLast4', async () => {
    const { token } = await createActor();

    const createRes = await request(app)
      .post('/api/v1/teachers')
      .set('Authorization', `Bearer ${token}`)
      .send({
        fullName: 'Ms. Sana Tariq',
        email: 'sana@osqure.edu',
        phone: '03211234567',
        cnic: '42101-1234567-9',
        monthlySalary: 65000,
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.teacher.employeeId).toBe('OSQ-T-001');
    expect(createRes.body.teacher.cnicLast4).toBe('5679');
    expect(createRes.body.teacher.cnicEncrypted).toBeUndefined();

    const dbTeacher = await models.Teacher.findById(createRes.body.teacher._id).select('+cnicEncrypted');
    expect(dbTeacher.cnicLast4).toBe('5679');
    expect(decryptCnic(dbTeacher.cnicEncrypted)).toBe('4210112345679');
  });

  test('Courses, Batches, and Enrollments lifecycle + teacher read-only boundary', async () => {
    const admin = await createActor();
    const teacher = await createActor({
      role: 'teacher',
      permissions: ['batches', 'attendance'],
      email: 't1@osqure.edu',
    });

    const courseRes = await request(app)
      .post('/api/v1/courses')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ name: 'FSc Pre-Engineering', monthlyFee: 8500 });
    expect(courseRes.status).toBe(201);

    const batchRes = await request(app)
      .post('/api/v1/batches')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        name: 'Morning A',
        courseId: courseRes.body.course._id,
        days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
        startTime: '08:30',
        endTime: '11:30',
        capacity: 30,
      });
    expect(batchRes.status).toBe(201);

    const student = await models.Student.create({
      rollNo: 'OSQ-0001',
      fullName: 'Bilal Ahmed',
      parentName: 'Ahmed Ali',
      phone: '03121234567',
    });

    const enrollRes = await request(app)
      .post(`/api/v1/batches/${batchRes.body.batch._id}/enroll`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ studentId: student._id.toString() });
    expect(enrollRes.status).toBe(201);
    expect(enrollRes.body.enrollment.feeAmount).toBe(8500);

    // Teacher can read batches, but cannot create courses
    const teacherGetBatches = await request(app)
      .get('/api/v1/batches')
      .set('Authorization', `Bearer ${teacher.token}`);
    expect(teacherGetBatches.status).toBe(200);
    expect(teacherGetBatches.body.items[0].enrolledCount).toBe(1);

    const teacherPostCourse = await request(app)
      .post('/api/v1/courses')
      .set('Authorization', `Bearer ${teacher.token}`)
      .send({ name: 'Unauthorized Course', monthlyFee: 5000 });
    expect(teacherPostCourse.status).toBe(403);

    const leaveRes = await request(app)
      .post(`/api/v1/enrollments/${enrollRes.body.enrollment._id}/leave`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(leaveRes.status).toBe(200);
    expect(leaveRes.body.enrollment.status).toBe('left');
  });

  test('importStudents.js supports --dry-run and real import with template CSV', async () => {
    const templatePath = path.resolve(
      __dirname,
      '../../../docs/reference/students-import-template.csv'
    );
    const templateCsv = fs.readFileSync(templatePath, 'utf8');

    // Dry run must NOT write anything
    const drySummary = await importStudentsFromCsv(templateCsv, { dryRun: true });
    expect(drySummary.newCount).toBe(1);
    expect(drySummary.errorCount).toBe(0);
    expect(await models.Student.countDocuments()).toBe(0);

    // Real run creates student with exact rollNo, course, batch, and enrollment
    const realSummary = await importStudentsFromCsv(templateCsv, { dryRun: false });
    expect(realSummary.newCount).toBe(1);
    expect(realSummary.errorCount).toBe(0);

    const imported = await models.Student.findOne({ rollNo: 'OLD-0001' });
    expect(imported).toBeTruthy();
    expect(imported.importedFromOld).toBe(true);
    expect(imported.fullName).toBe('Ahmed Raza');
    expect(await models.Course.countDocuments({ name: 'Matric Science' })).toBe(1);
    expect(await models.Batch.countDocuments({ name: 'Morning A' })).toBe(1);
    expect(await models.Enrollment.countDocuments({ studentId: imported._id, status: 'active' })).toBe(1);

    // Second run updates existing student idempotently and rejects invalid rows
    const secondCsv = `${templateCsv.trim()}\n,Missing Roll,Parent,03000000000,Lahore,2009-01-01,male,Matric Science,Morning A,active`;
    const secondSummary = await importStudentsFromCsv(secondCsv, { dryRun: false });
    expect(secondSummary.updatedCount).toBe(1);
    expect(secondSummary.errorCount).toBe(1);
    expect(secondSummary.errors[0].rowNumber).toBe(3);
  });
});
