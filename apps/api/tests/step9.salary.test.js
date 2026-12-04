process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-32-chars-min';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-key-32-chars-min';

const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../src/app');
const models = require('../src/models');
const { hashPassword } = require('../src/utils/hash');
const { signAccessToken } = require('../src/utils/tokens');
const { countWorkingDaysInMonth } = require('../src/services/salary');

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

describe('Step 9: Salary calculation and salaryPayments', () => {
  test('countWorkingDaysInMonth subtracts offDays accurately', () => {
    // December 2026 has 31 days and 4 Sundays (6, 13, 20, 27) -> 27 working days
    expect(countWorkingDaysInMonth('2026-12', ['Sun'])).toBe(27);
  });

  test('GET /salary calculates lateDays, absentDays, leave exemption, deduction, and net per Section 7.3', async () => {
    const passwordHash = await hashPassword('Password123!');
    const admin = await models.User.create({
      fullName: 'Payroll Admin',
      email: 'payroll@osqure.edu',
      passwordHash,
      role: 'admin',
      permissions: ['salary'],
      status: 'active',
    });
    const token = signAccessToken(admin);

    await models.Setting.create({ key: 'default', offDays: ['Sun'] });

    const tUser = await models.User.create({
      fullName: 'Sir Usman',
      email: 'usman@osqure.edu',
      passwordHash,
      role: 'teacher',
      permissions: ['attendance'],
    });

    const teacher = await models.Teacher.create({
      userId: tUser._id,
      employeeId: 'OSQ-T-001',
      fullName: 'Sir Usman',
      phone: '03001234567',
      monthlySalary: 54000, // 54,000 / 27 working days = 2,000 PKR/day
      status: 'active',
    });

    // 4 late days -> floor(4/3) = 1 deducted day; 1 absent -> +1 deducted day; 2 approved leaves -> 0 deduction
    await models.Attendance.insertMany([
      { personType: 'teacher', personId: teacher._id, date: '2026-12-01', status: 'late' },
      { personType: 'teacher', personId: teacher._id, date: '2026-12-02', status: 'late' },
      { personType: 'teacher', personId: teacher._id, date: '2026-12-03', status: 'late' },
      { personType: 'teacher', personId: teacher._id, date: '2026-12-04', status: 'late' },
      { personType: 'teacher', personId: teacher._id, date: '2026-12-05', status: 'absent' },
      { personType: 'teacher', personId: teacher._id, date: '2026-12-07', status: 'leave' },
      { personType: 'teacher', personId: teacher._id, date: '2026-12-08', status: 'leave' },
    ]);

    const res = await request(app)
      .get('/api/v1/salary?month=2026-12')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.workingDays).toBe(27);
    expect(res.body.items).toHaveLength(1);

    const row = res.body.items[0];
    expect(row.lateDays).toBe(4);
    expect(row.absentDays).toBe(1);
    expect(row.leaveDays).toBe(2);
    expect(row.deductedDays).toBe(2);
    expect(row.gross).toBe(54000);
    expect(row.deduction).toBe(4000);
    expect(row.net).toBe(50000);
    expect(row.isPaid).toBe(false);

    // Mark as paid
    const payRes = await request(app)
      .post(`/api/v1/salary/${teacher._id}/pay`)
      .set('Authorization', `Bearer ${token}`)
      .send({ month: '2026-12', method: 'bank' });

    expect(payRes.status).toBe(201);
    expect(payRes.body.salaryPayment.net).toBe(50000);
    expect(payRes.body.salaryPayment.method).toBe('bank');

    // Duplicate payment for the same month must be blocked
    const dupRes = await request(app)
      .post(`/api/v1/salary/${teacher._id}/pay`)
      .set('Authorization', `Bearer ${token}`)
      .send({ month: '2026-12', method: 'cash' });
    expect(dupRes.status).toBe(409);

    const audit = await models.AuditLog.findOne({ action: 'SALARY_PAID' });
    expect(audit).toBeTruthy();
  });
});
