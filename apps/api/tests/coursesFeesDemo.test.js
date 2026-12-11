process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-32-chars-min';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-key-32-chars-min';

const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const app = require('../src/app');
const models = require('../src/models');
const { Course, Batch, Student, Enrollment, FeeVoucher, User } = models;
const { hashPassword } = require('../src/utils/hash');
const { signAccessToken } = require('../src/utils/tokens');
const { importCoursesFromCsv } = require('../src/scripts/importCourses');
const { generateMonthlyVouchers } = require('../src/services/vouchers');
const { seedDemoData, removeDemoData } = require('../src/scripts/seedDemo');

describe('Courses import, student fees, vouchers, overdue & demo seed', () => {
  let replSet;
  let adminToken;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(replSet.getUri());
    await Promise.all(Object.values(models).map((Model) => Model.init()));
  });

  beforeEach(async () => {
    await Promise.all(
      Object.values(models)
        .filter((Model) => Model.modelName !== 'AuditLog')
        .map((Model) => Model.deleteMany({}))
    );
    const admin = await User.create({
      email: 'admin@osqure.test',
      passwordHash: await hashPassword('Password123!'),
      role: 'admin',
      fullName: 'Test Admin',
      permissions: ['*'],
      status: 'active',
    });
    adminToken = signAccessToken(admin);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (replSet) await replSet.stop();
  });

  test('course import dry-run, real run, and update by name (case-insensitive)', async () => {
    const csv1 = [
      'name,category,durationMonths,monthlyFee,registrationFee,schedule',
      'Web Dev,Software,6,8000,2000,2 hrs / 3 days',
      'Free Workshop,General,1,0,0,1 hr',
    ].join('\n');

    const dry = await importCoursesFromCsv(csv1, { dryRun: true });
    expect(dry.created).toBe(2);
    expect(dry.warnings.length).toBe(1);
    expect(await Course.countDocuments()).toBe(0);

    const real = await importCoursesFromCsv(csv1, { dryRun: false });
    expect(real.created).toBe(2);
    expect(await Course.countDocuments()).toBe(2);

    const csv2 = [
      'name,category,durationMonths,monthlyFee,registrationFee,schedule',
      'web dev,Software,6,9000,2500,2 hrs / 3 days',
    ].join('\n');
    const updated = await importCoursesFromCsv(csv2, { dryRun: false });
    expect(updated.updated).toBe(1);
    expect(updated.created).toBe(0);
    const webDev = await Course.findOne({ name: /web dev/i }).lean();
    expect(webDev.monthlyFee).toBe(9000);
    expect(webDev.registrationFee).toBe(2500);
  });

  test('first voucher on student creation with registration & previous_dues, no duplicate voucher', async () => {
    const course = await Course.create({
      name: 'Node Bootcamp',
      monthlyFee: 7000,
      registrationFee: 1500,
      isActive: true,
    });
    const batch = await Batch.create({
      name: 'Batch 1',
      courseId: course._id,
      status: 'active',
    });

    const res = await request(app)
      .post('/api/v1/students')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fullName: 'Zaid Khan',
        parentName: 'Imran Khan',
        parentPhone: '03001112233',
        phone: '03112223344',
        courseId: course._id.toString(),
        batchId: batch._id.toString(),
        monthlyFee: 7000,
        registrationFee: 1500,
        openingBalance: 2500,
        feeStartMonth: '2026-12',
      });

    expect(res.status).toBe(201);
    const vouchers = await FeeVoucher.find({ studentId: res.body.student._id }).lean();
    expect(vouchers).toHaveLength(1);
    expect(vouchers[0].month).toBe('2026-12');
    expect(vouchers[0].total).toBe(11000);
    expect(vouchers[0].lines.map((l) => l.kind)).toEqual(
      expect.arrayContaining(['monthly', 'registration', 'previous_dues'])
    );

    const dupSummary = await generateMonthlyVouchers({ month: '2026-12' });
    expect(dupSummary.createdCount).toBe(0);
    expect(await FeeVoucher.countDocuments({ studentId: res.body.student._id })).toBe(1);
  });

  test('zero-fee enrollment is skipped by generateMonthlyVouchers', async () => {
    const course = await Course.create({ name: 'Free Course', monthlyFee: 0, isActive: true });
    const batch = await Batch.create({ name: 'Free Batch', courseId: course._id, status: 'active' });
    const student = await Student.create({
      rollNo: 'OSQ-9991',
      fullName: 'Zero Fee Student',
      parentName: 'Parent',
      phone: '03001234567',
      status: 'active',
    });
    await Enrollment.create({
      studentId: student._id,
      batchId: batch._id,
      feeAmount: 0,
      status: 'active',
    });

    const summary = await generateMonthlyVouchers({ month: '2026-12' });
    expect(summary.feeNotSetCount).toBe(1);
    expect(summary.createdCount).toBe(0);
    expect(await FeeVoucher.countDocuments({ studentId: student._id })).toBe(0);
  });

  test('overdue filter and ordering, plus demo seed and remove', async () => {
    const seeded = await seedDemoData();
    expect(seeded.students).toBe(8);
    expect(await Student.countDocuments({ rollNo: /^DEMO-/ })).toBe(8);

    const res = await request(app)
      .get('/api/v1/fees/vouchers?overdue=true')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeGreaterThanOrEqual(4);
    expect(res.body.totalOverdue).toBeGreaterThan(0);

    const days = res.body.items.map((i) => i.daysOverdue);
    for (let i = 1; i < days.length; i++) {
      expect(days[i - 1]).toBeGreaterThanOrEqual(days[i]);
    }

    await removeDemoData();
    expect(await Student.countDocuments({ rollNo: /^DEMO-/ })).toBe(0);
    expect(await Course.countDocuments({ name: /^DEMO / })).toBe(0);
    expect(await Batch.countDocuments({ name: /^DEMO / })).toBe(0);
  });
});
