process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-32-chars-min';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-key-32-chars-min';

const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../src/app');
const models = require('../src/models');
const { hashPassword } = require('../src/utils/hash');
const { signAccessToken } = require('../src/utils/tokens');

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

describe('Step 11: Announcements CRUD', () => {
  test('admin can create, list, and archive announcements; teacher can only read', async () => {
    const passwordHash = await hashPassword('Password123!');
    const admin = await models.User.create({
      fullName: 'Admin',
      email: 'admin@osqure.edu',
      passwordHash,
      role: 'admin',
      permissions: ['announcements'],
      status: 'active',
    });
    const teacher = await models.User.create({
      fullName: 'Teacher',
      email: 'teacher@osqure.edu',
      passwordHash,
      role: 'teacher',
      permissions: ['announcements'],
      status: 'active',
    });

    const adminToken = signAccessToken(admin);
    const teacherToken = signAccessToken(teacher);

    const createRes = await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Winter Vacation Notice',
        message: 'Campus will remain closed from **25 Dec** to **1 Jan**.',
        audience: 'all',
        category: 'holiday',
        priority: 'high',
        status: 'published',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.announcement.title).toBe('Winter Vacation Notice');

    const teacherList = await request(app)
      .get('/api/v1/announcements')
      .set('Authorization', `Bearer ${teacherToken}`);
    expect(teacherList.status).toBe(200);
    expect(teacherList.body.items).toHaveLength(1);

    const teacherPost = await request(app)
      .post('/api/v1/announcements')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ title: 'Blocked', message: 'Should fail' });
    expect(teacherPost.status).toBe(403);

    const archiveRes = await request(app)
      .patch(`/api/v1/announcements/${createRes.body.announcement._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'archived' });
    expect(archiveRes.status).toBe(200);
    expect(archiveRes.body.announcement.status).toBe('archived');
  });
});
