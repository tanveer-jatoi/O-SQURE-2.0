const { getKarachiDateString } = require('../utils/dates');
const { computeStudentDiscount, toWholePkr } = require('../utils/money');
const { getNextSequence, formatVoucherNo } = require('./counters');
const { Student, Enrollment, FeeVoucher, Setting } = require('../models');

async function getSettingsDoc() {
  return Setting.findOneAndUpdate(
    { key: 'default' },
    { $setOnInsert: { key: 'default' } },
    { upsert: true, new: true }
  );
}

function getCurrentKarachiMonth(now = new Date()) {
  return getKarachiDateString(now).slice(0, 7); // YYYY-MM
}

function buildDueDate(monthStr, dueDay = 10) {
  const [y, m] = monthStr.split('-').map(Number);
  const clampedDay = Math.min(28, Math.max(1, Number(dueDay) || 10));
  return new Date(Date.UTC(y, m - 1, clampedDay, 18, 59, 59));
}

async function generateMonthlyVouchers({ month = getCurrentKarachiMonth() } = {}) {
  const settings = await getSettingsDoc();
  const dueDate = buildDueDate(month, settings.dueDay || 10);
  const year = Number(month.slice(0, 4));

  const activeStudents = await Student.find({ status: 'active' }).lean();
  let createdCount = 0;
  let skippedCount = 0;

  for (const student of activeStudents) {
    const existing = await FeeVoucher.findOne({ studentId: student._id, month })
      .select('_id')
      .lean();
    if (existing) {
      skippedCount += 1;
      continue;
    }

    const enrollments = await Enrollment.find({ studentId: student._id, status: 'active' }).lean();
    if (enrollments.length === 0) {
      skippedCount += 1;
      continue;
    }

    const lines = enrollments.map((e) => ({
      enrollmentId: e._id,
      batchId: e.batchId,
      amount: Math.max(0, toWholePkr(e.feeAmount) - toWholePkr(e.discount)),
    }));

    const subtotal = lines.reduce((sum, l) => sum + l.amount, 0);
    const discount = computeStudentDiscount(subtotal, student.discount);
    const total = Math.max(0, subtotal - discount);

    const seq = await getNextSequence(`voucher-${year}`);
    const voucherNo = formatVoucherNo(year, seq);

    await FeeVoucher.create({
      voucherNo,
      studentId: student._id,
      month,
      lines,
      discount,
      fine: 0,
      total,
      paidAmount: 0,
      dueDate,
      status: total === 0 ? 'paid' : 'unpaid',
    });

    createdCount += 1;
  }

  return { month, createdCount, skippedCount };
}

async function applyLateFines({ now = new Date() } = {}) {
  const settings = await getSettingsDoc();
  const fineAmount = toWholePkr(settings.lateFine?.amount || 0);
  if (fineAmount <= 0) {
    return { updatedCount: 0, reason: 'NO_LATE_FINE_CONFIGURED' };
  }

  const todayStr = getKarachiDateString(now);
  const [y, m, d] = todayStr.split('-').map(Number);
  const startOfTodayUtc = new Date(Date.UTC(y, m - 1, d, 0, 0, 0));

  const candidates = await FeeVoucher.find({
    status: 'unpaid',
    fine: 0,
  });
  const partialCandidates = await FeeVoucher.find({
    status: 'partial',
    fine: 0,
  });

  const overdueVouchers = [...candidates, ...partialCandidates].filter(
    (v) => v.dueDate && v.dueDate < startOfTodayUtc
  );

  let updatedCount = 0;
  for (const voucher of overdueVouchers) {
    let computedFine = fineAmount;
    if (settings.lateFine?.type === 'perDay') {
      const diffDays = Math.max(
        1,
        Math.floor((startOfTodayUtc.getTime() - voucher.dueDate.getTime()) / (24 * 60 * 60 * 1000))
      );
      computedFine = diffDays * fineAmount;
    }

    voucher.fine = computedFine;
    voucher.total += computedFine;
    await voucher.save();
    updatedCount += 1;
  }

  return { updatedCount };
}

module.exports = {
  getCurrentKarachiMonth,
  buildDueDate,
  generateMonthlyVouchers,
  applyLateFines,
};
