process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-32-chars-min';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-key-32-chars-min';

const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../src/app');
const models = require('../src/models');
const { hashPassword } = require('../src/utils/hash');
const { signAccessToken } = require('../src/utils/tokens');
const { clearDashboardCache } = require('../src/services/dashboard');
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
  clearDashboardCache();
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((c) => c.deleteMany({})));
});

describe('Step 10: Dashboard summary & 60s cache', () => {
  test('GET /api/v1/dashboard/summary aggregates live metrics and caches for 60s', async () => {
    const passwordHash = await hashPassword('Password123!');
    const admin = await models.User.create({
      fullName: 'Admin User',
      email: 'admin@osqure.edu',
      passwordHash,
      role: 'admin',
      permissions: ['*'],
      status: 'active',
    });
    const teacher = await models.User.create({
      fullName: 'Teacher User',
      email: 'teacher@osqure.edu',
      passwordHash,
      role: 'teacher',
      permissions: ['attendance'],
      status: 'active',
    });

    // Teacher cannot access admin dashboard
    const teacherRes = await request(app)
      .get('/api/v1/dashboard/summary')
      .set('Authorization', `Bearer ${signAccessToken(teacher)}`);
    expect(teacherRes.status).toBe(403);

    const student = await models.Student.create({
      rollNo: 'OSQ-001',
      fullName: 'Ahmed Raza',
      parentName: 'Raza Khan',
      phone: '03001234567',
      status: 'active',
    });

    const todayStr = getKarachiDateString();
    await models.Attendance.create({
      personType: 'student',
      personId: student._id,
      date: todayStr,
      status: 'present',
    });

    const overdueVoucher = await models.FeeVoucher.create({
      voucherNo: 'OSQ-2026-00001',
      studentId: student._id,
      month: '2026-11',
      total: 12000,
      paidAmount: 2000,
      dueDate: new Date('2026-11-10T18:59:59Z'),
      status: 'partial',
    });

    await models.Payment.create({
      voucherId: overdueVoucher._id,
      studentId: student._id,
      amount: 5000,
      method: 'cash',
      status: 'approved',
    });

    await models.Payment.create({
      voucherId: overdueVoucher._id,
      studentId: student._id,
      amount: 5000,
      method: 'jazzcash',
      transactionId: 'JC-123',
      status: 'pending',
    });

    const adminToken = signAccessToken(admin);
    const res1 = await request(app)
      .get('/api/v1/dashboard/summary')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res1.status).toBe(200);
    expect(res1.body.todayCollection.amount).toBe(5000);
    expect(res1.body.pendingApprovalsCount).toBe(1);
    expect(res1.body.todayAttendance).toEqual({ present: 1, total: 1, percentage: 100 });
    expect(res1.body.overdueFees).toEqual({ amount: 10000, studentCount: 1 });
    expect(res1.body.sevenDayCollection).toHaveLength(7);
    expect(res1.body.sevenDayCollection[6].dayLabel).toBe('Today');
    expect(res1.body.pendingPayments).toHaveLength(1);
    expect(res1.body.pendingPayments[0].studentInitials).toBe('AR');
    expect(res1.body.weekAttendance.students.days).toHaveLength(7);
    expect(res1.body.weekAttendance.teachers.days).toHaveLength(7);

    // Second request within 60s returns cached summary
    const res2 = await request(app)
      .get('/api/v1/dashboard/summary')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res2.status).toBe(200);
    expect(res2.body.generatedAt).toBe(res1.body.generatedAt);
  });
});
