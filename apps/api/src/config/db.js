const mongoose = require('mongoose');
const env = require('./env');

// Block NoSQL operator injection in filter queries globally.
mongoose.set('sanitizeFilter', true);

async function connectDatabase(uri = env.mongodbUri) {
  if (!uri) {
    throw new Error('MONGODB_URI is required to connect to MongoDB Atlas.');
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  return mongoose.connection;
}

async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

function getDbStatus() {
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  return states[mongoose.connection.readyState] || 'unknown';
}

module.exports = {
  connectDatabase,
  disconnectDatabase,
  getDbStatus,
};
