const argon2 = require('argon2');
const env = require('../config/env');
const { connectDatabase, disconnectDatabase } = require('../config/db');
const { User, Setting } = require('../models');

async function seedAdmin({
  email = env.seedAdminEmail,
  password = env.seedAdminPassword,
  fullName = 'Owner Admin',
} = {}) {
  if (!email || !password) {
    throw new Error('SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD must be set.');
  }
  if (password.length < 8) {
    throw new Error('SEED_ADMIN_PASSWORD must be at least 8 characters.');
  }

  const normalizedEmail = email.trim().toLowerCase();
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });

  let admin = await User.findOne({ email: normalizedEmail });
  if (!admin) {
    admin = await User.create({
      fullName,
      email: normalizedEmail,
      passwordHash,
      role: 'admin',
      permissions: ['*'],
      status: 'active',
    });
  } else {
    admin.role = 'admin';
    admin.permissions = ['*'];
    admin.status = 'active';
    await admin.save();
  }

  await Setting.findOneAndUpdate(
    { key: 'default' },
    { $setOnInsert: { key: 'default' } },
    { upsert: true, new: true }
  );

  return admin;
}

if (require.main === module) {
  connectDatabase(env.mongodbUri)
    .then(() => seedAdmin())
    .then((admin) => {
      console.log(`Owner admin ready: ${admin.email} (permissions: ${admin.permissions.join(', ')})`);
      return disconnectDatabase();
    })
    .then(() => process.exit(0))
    .catch(async (err) => {
      console.error('Failed to seed admin:', err.message);
      await disconnectDatabase();
      process.exit(1);
    });
}

module.exports = { seedAdmin };
