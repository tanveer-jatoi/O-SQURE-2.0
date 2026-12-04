const cron = require('node-cron');
const { KARACHI_TZ, getKarachiTimeString, parseTimeToMinutes } = require('../utils/dates');
const { getSettingsDoc, runMarkAbsentJob } = require('../services/attendance');

let absentTask = null;

async function catchUpAbsentOnBoot() {
  const settings = await getSettingsDoc();
  const nowMinutes = parseTimeToMinutes(getKarachiTimeString());
  const cutoffMinutes = parseTimeToMinutes(settings.absentCutoff || '23:00');
  if (nowMinutes >= cutoffMinutes) {
    await runMarkAbsentJob(new Date());
  }
}

function startMarkAbsentJob() {
  if (absentTask) return absentTask;

  // Run daily at 23:00 Asia/Karachi (and catch up on boot if past cutoff)
  absentTask = cron.schedule(
    '0 23 * * *',
    () => {
      runMarkAbsentJob(new Date()).catch((err) => {
        console.error('[MARK_ABSENT_JOB_ERROR]', err.message);
      });
    },
    { timezone: KARACHI_TZ }
  );

  catchUpAbsentOnBoot().catch((err) => {
    console.error('[MARK_ABSENT_CATCHUP_ERROR]', err.message);
  });

  return absentTask;
}

function stopMarkAbsentJob() {
  if (absentTask) {
    absentTask.stop();
    absentTask = null;
  }
}

module.exports = {
  startMarkAbsentJob,
  stopMarkAbsentJob,
  catchUpAbsentOnBoot,
};
