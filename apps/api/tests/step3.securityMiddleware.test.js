process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-32-chars-min';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-key-32-chars-min';

const express = require('express');
const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../src/app');
const models = require('../src/models');
const { hashPassword } = require('../src/utils/hash');
const { signAccessToken } = require('../src/utils/tokens');
const { createLimiter } = require('../src/middleware/rateLimit');
const { errorHandler, normalizeError } = require('../src/middleware/errorHandler');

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

async function createUserWithToken({ role, permissions, email }) {
  const passwordHash = await hashPassword('Password123!');
  const user = await models.User.create({
    fullName: `${role} user`,
    email,
    passwordHash,
    role,
    permissions,
    status: 'active',
  });
  return { user, token: signAccessToken(user) };
}

describe('Step 3: requireRole, requirePermission, audit, errorHandler, rateLimit', () => {
  test('unauthenticated requests to protected routes return 401', async () => {
    const res = await request(app).get('/api/v1/audit');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  test('teacher is blocked by requireRole from admin endpoints and audit log is recorded', async () => {
    const { token } = await createUserWithToken({
      role: 'teacher',
      permissions: ['attendance', 'batches'],
      email: 'teacher@osqure.edu',
    });

    const res = await request(app)
      .get('/api/v1/audit')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN_ROLE');

    const denialLog = await models.AuditLog.findOne({ action: 'ACCESS_DENIED_ROLE' });
    expect(denialLog).toBeTruthy();
    expect(denialLog.role).toBe('teacher');
  });

  test('admin without audit permission is blocked by requirePermission; admin with audit or * succeeds', async () => {
    const limited = await createUserWithToken({
      role: 'admin',
      permissions: ['students', 'fees'],
      email: 'limited@osqure.edu',
    });

    const deniedRes = await request(app)
      .get('/api/v1/audit')
      .set('Authorization', `Bearer ${limited.token}`);
    expect(deniedRes.status).toBe(403);
    expect(deniedRes.body.error.code).toBe('FORBIDDEN_PERMISSION');

    const denialLog = await models.AuditLog.findOne({ action: 'ACCESS_DENIED_PERMISSION' });
    expect(denialLog).toBeTruthy();

    const fullAdmin = await createUserWithToken({
      role: 'admin',
      permissions: ['*'],
      email: 'owner@osqure.edu',
    });

    const okRes = await request(app)
      .get('/api/v1/audit')
      .set('Authorization', `Bearer ${fullAdmin.token}`);
    expect(okRes.status).toBe(200);
    expect(Array.isArray(okRes.body.items)).toBe(true);
    expect(okRes.body.items.length).toBeGreaterThanOrEqual(1);
  });

  test('/audit has no POST, PATCH, or DELETE routes (append-only)', async () => {
    const { token } = await createUserWithToken({
      role: 'admin',
      permissions: ['*'],
      email: 'owner2@osqure.edu',
    });

    const postRes = await request(app)
      .post('/api/v1/audit')
      .set('Authorization', `Bearer ${token}`)
      .send({ action: 'FAKE' });
    const patchRes = await request(app)
      .patch('/api/v1/audit/123')
      .set('Authorization', `Bearer ${token}`)
      .send({ action: 'FAKE' });
    const deleteRes = await request(app)
      .delete('/api/v1/audit/123')
      .set('Authorization', `Bearer ${token}`);

    expect(postRes.status).toBe(404);
    expect(patchRes.status).toBe(404);
    expect(deleteRes.status).toBe(404);
  });

  test('strict Zod validation rejects unknown fields on request body', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@osqure.edu',
      password: 'Password123!',
      extraMaliciousField: { $ne: null },
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('errorHandler normalizes malformed JSON, CastError, duplicate key, and 500 errors', async () => {
    const badJsonRes = await request(app)
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');
    expect(badJsonRes.status).toBe(400);
    expect(badJsonRes.body.error.code).toBe('INVALID_JSON');

    const castNorm = normalizeError({ name: 'CastError', path: '_id' });
    expect(castNorm.statusCode).toBe(400);
    expect(castNorm.code).toBe('INVALID_ID');

    const dupNorm = normalizeError({ code: 11000, keyPattern: { email: 1 } });
    expect(dupNorm.statusCode).toBe(409);
    expect(dupNorm.code).toBe('DUPLICATE_KEY');

    const miniApp = express();
    miniApp.get('/boom', () => {
      throw new Error('Sensitive DB detail');
    });
    miniApp.use(errorHandler);
    const boomRes = await request(miniApp).get('/boom');
    expect(boomRes.status).toBe(500);
    expect(boomRes.body.error.code).toBe('INTERNAL_ERROR');
  });

  test('rate limiter returns 429 RATE_LIMITED when threshold is exceeded', async () => {
    const miniApp = express();
    miniApp.use(
      createLimiter({
        windowMs: 60 * 1000,
        max: 2,
        skip: () => false,
        message: 'Too many test requests',
      })
    );
    miniApp.get('/ping', (_req, res) => res.json({ ok: true }));

    expect((await request(miniApp).get('/ping')).status).toBe(200);
    expect((await request(miniApp).get('/ping')).status).toBe(200);
    const limitedRes = await request(miniApp).get('/ping');
    expect(limitedRes.status).toBe(429);
    expect(limitedRes.body.error.code).toBe('RATE_LIMITED');
  });
});
