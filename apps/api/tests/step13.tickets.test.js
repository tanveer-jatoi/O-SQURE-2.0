const request = require('supertest');
const mongoose = require('mongoose');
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

async function seedTicketsWorld() {
  const passwordHash = await hashPassword('Password123!');

  const adminWithPerm = await models.User.create({
    fullName: 'Tickets Admin',
    email: 'tickets-admin@osqure.edu',
    passwordHash,
    role: 'admin',
    permissions: ['tickets'],
    status: 'active',
  });

  const adminWithoutPerm = await models.User.create({
    fullName: 'Fees Admin',
    email: 'fees-admin@osqure.edu',
    passwordHash,
    role: 'admin',
    permissions: ['fees'],
    status: 'active',
  });

  const s1User = await models.User.create({
    fullName: 'Student One',
    loginId: 'OSQ-0001',
    passwordHash,
    role: 'student',
    permissions: [],
    status: 'active',
  });

  const s1 = await models.Student.create({
    userId: s1User._id,
    rollNo: 'OSQ-0001',
    fullName: 'Student One',
    parentName: 'Parent One',
    phone: '03001112233',
    status: 'active',
  });

  const s2User = await models.User.create({
    fullName: 'Student Two',
    loginId: 'OSQ-0002',
    passwordHash,
    role: 'student',
    permissions: [],
    status: 'active',
  });

  const s2 = await models.Student.create({
    userId: s2User._id,
    rollNo: 'OSQ-0002',
    fullName: 'Student Two',
    parentName: 'Parent Two',
    phone: '03004445566',
    status: 'active',
  });

  return {
    adminToken: signAccessToken(adminWithPerm),
    noPermToken: signAccessToken(adminWithoutPerm),
    s1Token: signAccessToken(s1User),
    s2Token: signAccessToken(s2User),
    s1,
    s2,
  };
}

describe('Step Tickets: Student & Admin Tickets', () => {
  test('student isolation, unread flag, closed ticket reply block, permission check, and audit logs', async () => {
    const { adminToken, noPermToken, s1Token, s2Token } = await seedTicketsWorld();

    // Rating only allowed for feedback
    const badRating = await request(app)
      .post('/api/v1/me/tickets')
      .set('Authorization', `Bearer ${s1Token}`)
      .send({
        type: 'query',
        subject: 'Timing question',
        message: 'What time does class start?',
        rating: 5,
      });
    expect(badRating.status).toBe(400);

    // Student 1 creates a feedback ticket
    const created = await request(app)
      .post('/api/v1/me/tickets')
      .set('Authorization', `Bearer ${s1Token}`)
      .send({
        type: 'feedback',
        subject: 'Great lecture',
        message: 'Very helpful class today.',
        rating: 5,
      });
    expect(created.status).toBe(201);
    const ticketId = created.body.ticket._id;
    expect(created.body.ticket.studentUnread).toBe(false);

    // Ticket creation is never audit-logged
    const createAudits = await models.AuditLog.find({ entityId: ticketId.toString() }).lean();
    expect(createAudits).toHaveLength(0);

    // Student 2 cannot see Student 1's ticket
    const s2List = await request(app)
      .get('/api/v1/me/tickets')
      .set('Authorization', `Bearer ${s2Token}`);
    expect(s2List.status).toBe(200);
    expect(s2List.body.items).toHaveLength(0);

    const s2Get = await request(app)
      .get(`/api/v1/me/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${s2Token}`);
    expect(s2Get.status).toBe(404);

    // Admin without "tickets" permission gets 403
    const deniedAdmin = await request(app)
      .get('/api/v1/tickets')
      .set('Authorization', `Bearer ${noPermToken}`);
    expect(deniedAdmin.status).toBe(403);

    // Admin with "tickets" permission lists and replies -> sets studentUnread = true & audits
    const adminList = await request(app)
      .get('/api/v1/tickets?type=feedback')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminList.status).toBe(200);
    expect(adminList.body.items).toHaveLength(1);

    const adminReply = await request(app)
      .post(`/api/v1/tickets/${ticketId}/replies`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ message: 'Thank you for your feedback!' });
    expect(adminReply.status).toBe(201);
    expect(adminReply.body.ticket.studentUnread).toBe(true);
    expect(adminReply.body.ticket.replies).toHaveLength(1);

    const replyAudit = await models.AuditLog.findOne({
      action: 'TICKET_REPLIED',
      entityId: ticketId.toString(),
    }).lean();
    expect(replyAudit).toBeTruthy();

    // Student 1 opens ticket -> studentUnread resets to false
    const s1Open = await request(app)
      .get(`/api/v1/me/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${s1Token}`);
    expect(s1Open.status).toBe(200);
    expect(s1Open.body.ticket.studentUnread).toBe(false);

    // Admin closes ticket -> audits status change
    const closeRes = await request(app)
      .patch(`/api/v1/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'closed' });
    expect(closeRes.status).toBe(200);
    expect(closeRes.body.ticket.status).toBe('closed');

    const statusAudit = await models.AuditLog.findOne({
      action: 'TICKET_STATUS_UPDATED',
      entityId: ticketId.toString(),
    }).lean();
    expect(statusAudit).toBeTruthy();

    // Student cannot reply to closed ticket
    const closedReply = await request(app)
      .post(`/api/v1/me/tickets/${ticketId}/replies`)
      .set('Authorization', `Bearer ${s1Token}`)
      .send({ message: 'One more thing' });
    expect(closedReply.status).toBe(400);
    expect(closedReply.body.error.code).toBe('TICKET_CLOSED');
  });

  test('student is rate-limited to 5 new tickets per day', async () => {
    const { s1Token } = await seedTicketsWorld();

    for (let i = 1; i <= 5; i += 1) {
      const res = await request(app)
        .post('/api/v1/me/tickets')
        .set('Authorization', `Bearer ${s1Token}`)
        .send({
          type: 'support',
          subject: `Support ${i}`,
          message: `Message ${i}`,
        });
      expect(res.status).toBe(201);
    }

    const sixth = await request(app)
      .post('/api/v1/me/tickets')
      .set('Authorization', `Bearer ${s1Token}`)
      .send({
        type: 'support',
        subject: 'Support 6',
        message: 'Should be rate limited',
      });
    expect(sixth.status).toBe(429);
    expect(sixth.body.error.code).toBe('RATE_LIMITED');
  });
});
