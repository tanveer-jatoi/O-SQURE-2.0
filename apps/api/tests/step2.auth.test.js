process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-32-chars-min';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-key-32-chars-min';

const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../src/app');
const models = require('../src/models');
const { hashPassword } = require('../src/utils/hash');
const { sha256 } = require('../src/utils/crypto');
const env = require('../src/config/env');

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

async function createTestUser(overrides = {}) {
  const passwordHash = await hashPassword(overrides.password || 'Password123!');
  return models.User.create({
    fullName: overrides.fullName || 'Test Admin',
    email: overrides.email || 'admin@osqure.edu',
    passwordHash,
    role: overrides.role || 'admin',
    permissions: overrides.permissions || ['*'],
    status: overrides.status || 'active',
  });
}

describe('Step 2: Auth (login, lockout, refresh rotation & reuse, logout, me, forgot/reset, change-password)', () => {
  test('login happy path sets httpOnly refresh cookie and returns accessToken + user', async () => {
    await createTestUser();

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@osqure.edu', password: 'Password123!' });

    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.user.email).toBe('admin@osqure.edu');
    expect(res.body.user.passwordHash).toBeUndefined();

    const cookies = res.headers['set-cookie'];
    expect(cookies).toBeDefined();
    expect(cookies[0]).toMatch(/osqure_refresh_token=/);
    expect(cookies[0]).toMatch(/HttpOnly/i);
  });

  test('login rejects disabled accounts and locks out after 5 wrong attempts', async () => {
    await createTestUser({ email: 'disabled@osqure.edu', status: 'disabled' });
    const disabledRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'disabled@osqure.edu', password: 'Password123!' });
    expect(disabledRes.status).toBe(403);

    await createTestUser({ email: 'lockme@osqure.edu' });
    for (let i = 0; i < 4; i += 1) {
      const failRes = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'lockme@osqure.edu', password: 'WrongPassword' });
      expect(failRes.status).toBe(401);
    }

    // 5th wrong attempt triggers 15-minute lockout
    const lockRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'lockme@osqure.edu', password: 'WrongPassword' });
    expect(lockRes.status).toBe(423);
    expect(lockRes.body.error.message).toMatch(/15 minutes/i);

    // Even the correct password is blocked while locked
    const blockedRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'lockme@osqure.edu', password: 'Password123!' });
    expect(blockedRes.status).toBe(423);
  });

  test('GET /api/v1/auth/me requires valid Bearer accessToken', async () => {
    await createTestUser();

    const unauth = await request(app).get('/api/v1/auth/me');
    expect(unauth.status).toBe(401);

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@osqure.edu', password: 'Password123!' });

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('admin@osqure.edu');
  });

  test('refresh rotates token and revokes entire family on reuse detection', async () => {
    await createTestUser();
    const agent = request.agent(app);

    const loginRes = await agent
      .post('/api/v1/auth/login')
      .send({ email: 'admin@osqure.edu', password: 'Password123!' });
    const firstCookie = loginRes.headers['set-cookie'][0];

    // Rotate once via agent
    const refresh1 = await agent.post('/api/v1/auth/refresh');
    expect(refresh1.status).toBe(200);
    expect(refresh1.body.accessToken).toBeTruthy();

    // Replay the old (first) cookie -> triggers reuse detection
    const replayRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', firstCookie);
    expect(replayRes.status).toBe(401);
    expect(replayRes.body.error.code).toBe('REFRESH_TOKEN_REUSED');

    // Now even the newest token in the agent's family must be revoked
    const refreshAfterReuse = await agent.post('/api/v1/auth/refresh');
    expect(refreshAfterReuse.status).toBe(401);
  });

  test('logout revokes refresh token and clears cookie', async () => {
    await createTestUser();
    const agent = request.agent(app);

    await agent
      .post('/api/v1/auth/login')
      .send({ email: 'admin@osqure.edu', password: 'Password123!' });

    const logoutRes = await agent.post('/api/v1/auth/logout');
    expect(logoutRes.status).toBe(200);

    const refreshRes = await agent.post('/api/v1/auth/refresh');
    expect(refreshRes.status).toBe(401);
  });

  test('forgot-password + reset-password works end-to-end and revokes refresh tokens', async () => {
    const user = await createTestUser({ email: 'reset@osqure.edu' });

    // Non-existent email still returns the same neutral 200 message
    const unknownRes = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'nobody@osqure.edu' });
    expect(unknownRes.status).toBe(200);
    expect(unknownRes.body.message).toMatch(/If this email exists/i);

    // Mock fetch to verify Resend HTTP adapter when EMAIL_API_KEY is set
    const originalFetch = global.fetch;
    const originalKey = env.emailApiKey;
    const originalProvider = env.emailProvider;
    env.emailProvider = 'resend';
    env.emailApiKey = 're_test_key';
    let capturedEmailBody = null;
    global.fetch = jest.fn(async (_url, opts) => {
      capturedEmailBody = JSON.parse(opts.body);
      return {
        ok: true,
        json: async () => ({ id: 'msg_123' }),
      };
    });

    try {
      const forgotRes = await request(app)
        .post('/api/v1/auth/forgot-password')
        .send({ email: 'reset@osqure.edu' });
      expect(forgotRes.status).toBe(200);
      expect(capturedEmailBody).toBeTruthy();
      expect(capturedEmailBody.to).toEqual(['reset@osqure.edu']);

      const match = capturedEmailBody.text.match(/token=([a-f0-9]+)/);
      expect(match).toBeTruthy();
      const rawToken = match[1];

      // Create an active refresh session to verify reset revokes it
      const agent = request.agent(app);
      await agent
        .post('/api/v1/auth/login')
        .send({ email: 'reset@osqure.edu', password: 'Password123!' });

      const resetRes = await request(app)
        .post('/api/v1/auth/reset-password')
        .send({ token: rawToken, newPassword: 'NewStrongPassword123!' });
      expect(resetRes.status).toBe(200);

      // Reusing the same reset token must fail
      const reuseResetRes = await request(app)
        .post('/api/v1/auth/reset-password')
        .send({ token: rawToken, newPassword: 'AnotherPassword123!' });
      expect(reuseResetRes.status).toBe(400);

      // Old refresh session must be revoked
      const refreshAfterReset = await agent.post('/api/v1/auth/refresh');
      expect(refreshAfterReset.status).toBe(401);

      // New password logs in cleanly
      const newLogin = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'reset@osqure.edu', password: 'NewStrongPassword123!' });
      expect(newLogin.status).toBe(200);

      const emailLogs = await models.EmailLog.find({ to: user.email });
      expect(emailLogs.length).toBeGreaterThanOrEqual(2);
    } finally {
      global.fetch = originalFetch;
      env.emailApiKey = originalKey;
      env.emailProvider = originalProvider;
    }

    // Expired reset token must be rejected
    await models.PasswordReset.create({
      userId: user._id,
      tokenHash: sha256('expired-token-123'),
      expiresAt: new Date(Date.now() - 1000),
    });
    const expiredRes = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: 'expired-token-123', newPassword: 'NewPassword123!' });
    expect(expiredRes.status).toBe(400);
  });

  test('change-password requires valid currentPassword and revokes active refresh tokens', async () => {
    await createTestUser({ email: 'change@osqure.edu' });
    const agent = request.agent(app);

    const loginRes = await agent
      .post('/api/v1/auth/login')
      .send({ email: 'change@osqure.edu', password: 'Password123!' });
    const accessToken = loginRes.body.accessToken;

    const wrongCurrent = await agent
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ currentPassword: 'WrongPassword!', newPassword: 'BrandNewPassword123!' });
    expect(wrongCurrent.status).toBe(400);

    const changeOk = await agent
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ currentPassword: 'Password123!', newPassword: 'BrandNewPassword123!' });
    expect(changeOk.status).toBe(200);

    const refreshAfterChange = await agent.post('/api/v1/auth/refresh');
    expect(refreshAfterChange.status).toBe(401);

    const loginNew = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'change@osqure.edu', password: 'BrandNewPassword123!' });
    expect(loginNew.status).toBe(200);
  });
});
