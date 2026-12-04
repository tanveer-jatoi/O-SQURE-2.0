const cron = require('node-cron');
const { KARACHI_TZ } = require('../utils/dates');
const { applyLateFines } = require('../services/vouchers');

let lateFineTask = null;

function startLateFinesJob() {
  if (lateFineTask) return lateFineTask;

  // Run daily at 00:10 Asia/Karachi
  lateFineTask = cron.schedule(
    '10 0 * * *',
    () => {
      applyLateFines().catch((err) => {
        console.error('[LATE_FINES_JOB_ERROR]', err.message);
      });
    },
    { timezone: KARACHI_TZ }
  );

  // Catch up on boot
  applyLateFines().catch((err) => {
    console.error('[LATE_FINES_CATCHUP_ERROR]', err.message);
  });

  return lateFineTask;
}

function stopLateFinesJob() {
  if (lateFineTask) {
    lateFineTask.stop();
    lateFineTask = null;
  }
}

module.exports = {
  startLateFinesJob,
  stopLateFinesJob,
};
