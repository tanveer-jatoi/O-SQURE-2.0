const cron = require('node-cron');
const { KARACHI_TZ } = require('../utils/dates');
const { generateMonthlyVouchers } = require('../services/vouchers');

let monthlyTask = null;

function startMonthlyVouchersJob() {
  if (monthlyTask) return monthlyTask;

  // Run at 00:05 on the 1st of every month in Asia/Karachi
  monthlyTask = cron.schedule(
    '5 0 1 * *',
    () => {
      generateMonthlyVouchers().catch((err) => {
        console.error('[MONTHLY_VOUCHERS_JOB_ERROR]', err.message);
      });
    },
    { timezone: KARACHI_TZ }
  );

  // Catch up on boot if this month's vouchers were missed
  generateMonthlyVouchers().catch((err) => {
    console.error('[MONTHLY_VOUCHERS_CATCHUP_ERROR]', err.message);
  });

  return monthlyTask;
}

function stopMonthlyVouchersJob() {
  if (monthlyTask) {
    monthlyTask.stop();
    monthlyTask = null;
  }
}

module.exports = {
  startMonthlyVouchersJob,
  stopMonthlyVouchersJob,
};
