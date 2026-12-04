process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-32-chars-min';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-key-32-chars-min';

const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

const app = require('../src/app');
const models = require('../src/models');
const { hashPassword } = require('../src/utils/hash');
const { signAccessToken } = require('../src/utils/tokens');
const { applyLateFines } = require('../src/services/vouchers');

let replSet;

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(replSet.getUri());
  await Promise.all(Object.values(models).map((Model) => Model.init()));
});

afterAll(async () => {
  await mongoose.disconnect();
  if (replSet) {
    await replSet.stop();
  }
});

afterEach(async () => {
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((c) => c.deleteMany({})));
});

async function seedFeeScenario() {
  const passwordHash = await hashPassword('Password123!');
  const admin = await models.User.create({
    fullName: 'Finance Admin',
    email: 'fees@osqure.edu',
    passwordHash,
    role: 'admin',
    permissions: ['fees'],
    status: 'active',
  });

  await models.Setting.create({
    key: 'default',
    dueDay: 10,
    lateFine: { type: 'flat', amount: 500 },
  });

  const course = await models.Course.create({ name: 'ICS Part 1', monthlyFee: 10000 });
  const batch = await models.Batch.create({
    name: 'Morning',
    courseId: course._id,
    status: 'active',
  });

  const student = await models.Student.create({
    rollNo: 'OSQ-001',
    fullName: 'Zainab Hashmi',
    parentName: 'Hashmi',
    phone: '03001112233',
    status: 'active',
    discount: { type: 'percent', value: 10, reason: 'Sibling' },
  });

  await models.Enrollment.create({
    studentId: student._id,
    batchId: batch._id,
    feeAmount: 10000,
    discount: 0,
    status: 'active',
  });

  return { admin, token: signAccessToken(admin), student };
}

describe('Step 8: Fees (vouchers, atomic payments & receipts, approvals, PDFs, late fines)', () => {
  test('generate monthly vouchers is idempotent and applies student discount', async () => {
    const { token } = await seedFeeScenario();

    const gen1 = await request(app)
      .post('/api/v1/fees/vouchers/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({ month: '2026-12' });

    expect(gen1.status).toBe(200);
    expect(gen1.body.createdCount).toBe(1);

    const gen2 = await request(app)
      .post('/api/v1/fees/vouchers/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({ month: '2026-12' });

    expect(gen2.status).toBe(200);
    expect(gen2.body.createdCount).toBe(0);
    expect(gen2.body.skippedCount).toBe(1);

    const voucher = await models.FeeVoucher.findOne({ month: '2026-12' });
    expect(voucher.discount).toBe(1000);
    expect(voucher.total).toBe(9000);
  });

  test('record payment creates Payment + Receipt and updates Voucher atomically in a transaction', async () => {
    const { token } = await seedFeeScenario();

    await request(app)
      .post('/api/v1/fees/vouchers/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({ month: '2026-12' });

    const voucher = await models.FeeVoucher.findOne({ month: '2026-12' });

    // Overpayment is rejected and leaves zero payments/receipts
    const overpayRes = await request(app)
      .post('/api/v1/fees/payments')
      .set('Authorization', `Bearer ${token}`)
      .send({ voucherId: voucher._id.toString(), amount: 9500, method: 'cash' });
    expect(overpayRes.status).toBe(400);
    expect(await models.Payment.countDocuments()).toBe(0);
    expect(await models.Receipt.countDocuments()).toBe(0);

    // Partial cash payment
    const pay1 = await request(app)
      .post('/api/v1/fees/payments')
      .set('Authorization', `Bearer ${token}`)
      .send({ voucherId: voucher._id.toString(), amount: 4000, method: 'cash' });
    expect(pay1.status).toBe(201);
    expect(pay1.body.voucher.status).toBe('partial');
    expect(pay1.body.voucher.paidAmount).toBe(4000);
    expect(pay1.body.receipt.receiptNo).toMatch(/^OSQ-R-\d{4}-\d{5}$/);

    // Remaining JazzCash payment
    const pay2 = await request(app)
      .post('/api/v1/fees/payments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        voucherId: voucher._id.toString(),
        amount: 5000,
        method: 'jazzcash',
        transactionId: 'JC-998877',
      });
    expect(pay2.status).toBe(201);
    expect(pay2.body.voucher.status).toBe('paid');
    expect(pay2.body.voucher.paidAmount).toBe(9000);

    // Voucher & Receipt PDFs stream valid %PDF- binary
    const vPdf = await request(app)
      .get(`/api/v1/fees/vouchers/${voucher._id}/pdf`)
      .set('Authorization', `Bearer ${token}`);
    expect(vPdf.status).toBe(200);
    expect(vPdf.headers['content-type']).toMatch(/application\/pdf/);

    const rPdf = await request(app)
      .get(`/api/v1/fees/receipts/${pay2.body.receipt._id}/pdf`)
      .set('Authorization', `Bearer ${token}`);
    expect(rPdf.status).toBe(200);
    expect(rPdf.headers['content-type']).toMatch(/application\/pdf/);
  });

  test('pending payment approve and reject flows work cleanly', async () => {
    const { token, student } = await seedFeeScenario();
    const voucher = await models.FeeVoucher.create({
      voucherNo: 'OSQ-2026-00099',
      studentId: student._id,
      month: '2026-11',
      lines: [],
      total: 9000,
      paidAmount: 0,
      dueDate: new Date('2026-11-10T18:59:59Z'),
      status: 'unpaid',
    });

    const p1 = await models.Payment.create({
      voucherId: voucher._id,
      studentId: student._id,
      amount: 9000,
      method: 'bank',
      transactionId: 'BNK-111',
      status: 'pending',
    });

    const p2 = await models.Payment.create({
      voucherId: voucher._id,
      studentId: student._id,
      amount: 3000,
      method: 'easypaisa',
      transactionId: 'EP-222',
      status: 'pending',
    });

    const approveRes = await request(app)
      .post(`/api/v1/fees/payments/${p1._id}/approve`)
      .set('Authorization', `Bearer ${token}`);
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.voucher.status).toBe('paid');
    expect(approveRes.body.receipt.amount).toBe(9000);

    const rejectRes = await request(app)
      .post(`/api/v1/fees/payments/${p2._id}/reject`)
      .set('Authorization', `Bearer ${token}`)
      .send({ rejectReason: 'Duplicate / unverified transaction ID' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.payment.status).toBe('rejected');
  });

  test('applyLateFines adds late fine once per overdue unpaid/partial voucher', async () => {
    const { student } = await seedFeeScenario();
    const voucher = await models.FeeVoucher.create({
      voucherNo: 'OSQ-2026-00100',
      studentId: student._id,
      month: '2026-11',
      lines: [],
      total: 9000,
      paidAmount: 0,
      dueDate: new Date('2026-11-10T18:59:59Z'),
      status: 'unpaid',
    });

    const run1 = await applyLateFines({ now: new Date('2026-11-15T10:00:00Z') });
    expect(run1.updatedCount).toBe(1);

    const updated = await models.FeeVoucher.findById(voucher._id);
    expect(updated.fine).toBe(500);
    expect(updated.total).toBe(9500);

    // Second run must not double-charge
    const run2 = await applyLateFines({ now: new Date('2026-11-16T10:00:00Z') });
    expect(run2.updatedCount).toBe(0);
  });
});
