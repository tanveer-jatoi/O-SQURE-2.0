const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../src/app');
const models = require('../src/models');
const {
  getNextSequence,
  formatVoucherNo,
  formatReceiptNo,
  formatRollNo,
} = require('../src/services/counters');
const { seedAdmin } = require('../src/scripts/seedAdmin');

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

describe('Step 1: Health, Models, Indexes, Counters, and seedAdmin', () => {
  test('GET /api/v1/health returns ok with connected db status', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.db).toBe('connected');
    expect(res.body.timezone).toBe('Asia/Karachi');
  });

  test('counters helper increments atomically and formats voucher, receipt, and roll numbers', async () => {
    const first = await getNextSequence('voucher-2026');
    const second = await getNextSequence('voucher-2026');
    expect(first).toBe(1);
    expect(second).toBe(2);
    expect(formatVoucherNo(2026, first)).toBe('OSQ-2026-00001');
    expect(formatReceiptNo(2026, second)).toBe('OSQ-R-2026-00002');

    const rollSeq = await getNextSequence('rollNo', { minValue: 100 });
    expect(rollSeq).toBe(100);
    expect(formatRollNo('OSQ-', rollSeq)).toBe('OSQ-0100');
  });

  test('seedAdmin creates owner admin with wildcard permissions and default settings idempotently', async () => {
    const admin1 = await seedAdmin({
      email: 'owner@osqure.edu',
      password: 'StrongPassword123',
    });
    expect(admin1.role).toBe('admin');
    expect(admin1.permissions).toEqual(['*']);
    expect(admin1.status).toBe('active');

    // Second run must be idempotent without duplicate key errors
    const admin2 = await seedAdmin({
      email: 'owner@osqure.edu',
      password: 'StrongPassword123',
    });
    expect(admin2._id.toString()).toBe(admin1._id.toString());

    const usersCount = await models.User.countDocuments();
    const settingsCount = await models.Setting.countDocuments();
    expect(usersCount).toBe(1);
    expect(settingsCount).toBe(1);
  });

  test('Student rollNo enforces case-insensitive uniqueness', async () => {
    await models.Student.create({
      rollNo: 'OSQ-001',
      fullName: 'Ali Raza',
      parentName: 'Tariq Mahmood',
      phone: '03001234567',
    });

    await expect(
      models.Student.create({
        rollNo: 'osq-001',
        fullName: 'Duplicate Student',
        parentName: 'Test Parent',
        phone: '03007654321',
      })
    ).rejects.toThrow();
  });

  test('AuditLog blocks updates and deletes (append-only)', async () => {
    const log = await models.AuditLog.create({
      action: 'TEST_ACTION',
      entityType: 'System',
      entityId: '1',
    });

    await expect(
      models.AuditLog.updateOne({ _id: log._id }, { $set: { action: 'TAMPERED' } })
    ).rejects.toThrow(/append-only/i);

    await expect(models.AuditLog.deleteOne({ _id: log._id })).rejects.toThrow(/append-only/i);
  });

  test('All 20 Mongoose models and their indexes are initialized', async () => {
    const modelNames = Object.keys(models);
    expect(modelNames).toHaveLength(20);

    const userIndexes = await models.User.collection.indexes();
    const studentIndexes = await models.Student.collection.indexes();
    const voucherIndexes = await models.FeeVoucher.collection.indexes();
    const auditIndexes = await models.AuditLog.collection.indexes();

    expect(userIndexes.some((idx) => idx.key.email === 1 && idx.unique)).toBe(true);
    expect(studentIndexes.some((idx) => idx.key.rollNo === 1 && idx.unique)).toBe(true);
    expect(
      voucherIndexes.some((idx) => idx.key.studentId === 1 && idx.key.month === 1 && idx.unique)
    ).toBe(true);
    expect(
      auditIndexes.some(
        (idx) => idx.key.createdAt === 1 && idx.expireAfterSeconds === 180 * 24 * 60 * 60
      )
    ).toBe(true);
  });

  test('recordAuditLog truncates userAgent to 150 characters', async () => {
    const { recordAuditLog } = require('../src/middleware/audit');
    const longUa = 'A'.repeat(250);
    await recordAuditLog({
      action: 'TEST_UA_TRUNCATION',
      entityType: 'System',
      req: { ip: '127.0.0.1', get: () => longUa },
    });
    const saved = await models.AuditLog.findOne({ action: 'TEST_UA_TRUNCATION' }).lean();
    expect(saved.userAgent).toHaveLength(150);
  });
});
