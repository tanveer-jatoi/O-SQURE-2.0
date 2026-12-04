const env = require('./config/env');
const { connectDatabase, disconnectDatabase } = require('./config/db');
const app = require('./app');
const { startMarkAbsentJob, stopMarkAbsentJob } = require('./jobs/markAbsent');
const { startMonthlyVouchersJob, stopMonthlyVouchersJob } = require('./jobs/monthlyVouchers');
const { startLateFinesJob, stopLateFinesJob } = require('./jobs/lateFines');

let server;

async function startServer() {
  await connectDatabase(env.mongodbUri);
  startMarkAbsentJob();
  startMonthlyVouchersJob();
  startLateFinesJob();
  server = app.listen(env.port, () => {
    console.log(`Osqure API listening on port ${env.port} (${env.nodeEnv})`);
  });
}

async function shutdown(signal) {
  console.log(`${signal} received, shutting down gracefully...`);
  stopMarkAbsentJob();
  stopMonthlyVouchersJob();
  stopLateFinesJob();
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await disconnectDatabase();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

if (require.main === module) {
  startServer().catch((err) => {
    console.error('Failed to start Osqure API:', err.message);
    process.exit(1);
  });
}

module.exports = { startServer, shutdown };
