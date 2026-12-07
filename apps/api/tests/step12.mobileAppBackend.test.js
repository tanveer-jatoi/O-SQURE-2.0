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

async function seedWorld() {
  const passwordHash = await hashPassword('Password123!');
  const admin = await models.User.create({
    fullName: 'Owner Admin',
    email: 'owner@osqure.edu',
    passwordHash,
    role: 'admin',
    permissions: ['*'],
    status: 'active',
  });

  const t1User = await models.User.create({
    fullName: 'Teacher One',
    email: 't1@osqure.edu',
    passwordHash,
    role: 'teacher',
    permissions: ['attendance', 'batches'],
    status: 'active',
  });
  const teacher1 = await models.Teacher.create({
    userId: t1User._id,
    employeeId: 'OSQ-T-001',
    fullName: 'Teacher One',
    phone: '03001110001',
    monthlySalary: 50000,
    status: 'active',
  });

  const t2User = await models.User.create({
    fullName: 'Teacher Two',
    email: 't2@osqure.edu',
    passwordHash,
    role: 'teacher',
    permissions: ['attendance', 'batches'],
    status: 'active',
  });
  const teacher2 = await models.Teacher.create({
    userId: t2User._id,
    employeeId: 'OSQ-T-002',
    fullName: 'Teacher Two',
    phone: '03001110002',
    monthlySalary: 50000,
    status: 'active',
  });

  const course = await models.Course.create({ name: 'ICS', monthlyFee: 8000 });
  const batch1 = await models.Batch.create({
    name: 'Batch A',
    courseId: course._id,
    teacherId: teacher1._id,
    days: ['Mon', 'Wed', 'Fri'],
    status: 'active',
  });
  const batch2 = await models.Batch.create({
    name: 'Batch B',
    courseId: course._id,
    teacherId: teacher2._id,
    days: ['Tue', 'Thu'],
    status: 'active',
  });

  const student1 = await models.Student.create({
    rollNo: 'OSQ-0001',
    fullName: 'Ali Raza',
    parentName: 'Raza Khan',
    phone: '03001234567',
    email: 'ali@example.com',
    address: 'Block 5, Clifton',
    status: 'active',
  });
  const student2 = await models.Student.create({
    rollNo: 'OSQ-0002',
    fullName: 'Sara Khan',
    parentName: 'Tariq Khan',
    phone: '03007654321',
    status: 'active',
  });

  await models.Enrollment.create({
    studentId: student1._id,
    batchId: batch1._id,
    feeAmount: 8000,
    status: 'active',
  });

  return {
    adminToken: signAccessToken(admin),
    teacher1,
    t1User,
    teacher2,
    batch1,
    batch2,
    student1,
    student2,
  };
}

describe('Step M-API: App Login, Student Self-Service, Teacher Routes, Marks', () => {
  test('student app-login lifecycle, web block, mustChangePassword gate, and app refresh', async () => {
    const { adminToken, student1 } = await seedWorld();

    // Admin creates app login for student1
    const createLogin = await request(app)
      .post(`/api/v1/students/${student1._id}/app-login`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(createLogin.status).toBe(201);
    expect(createLogin.body.loginId).toBe('OSQ-0001');
    expect(createLogin.body.temporaryPassword).toBeTruthy();
    const tempPw = createLogin.body.temporaryPassword;

    // Student cannot log in on web
    const webAttempt = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'ali@example.com', password: tempPw, client: 'web' });
    expect(webAttempt.status).toBe(401);
    expect(webAttempt.body.error.message).toBe('Invalid email or password');

    // Student logs in on app using roll number
    const appLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'osq-0001', password: tempPw, client: 'app' });
    expect(appLogin.status).toBe(200);
    expect(appLogin.body.accessToken).toBeTruthy();
    expect(appLogin.body.refreshToken).toBeTruthy();
    expect(appLogin.body.user.mustChangePassword).toBe(true);

    // mustChangePassword gate blocks /me/home with 403 MUST_CHANGE_PASSWORD, allows GET /me
    const blockedHome = await request(app)
      .get('/api/v1/me/home')
      .set('Authorization', `Bearer ${appLogin.body.accessToken}`);
    expect(blockedHome.status).toBe(403);
    expect(blockedHome.body.code).toBe('MUST_CHANGE_PASSWORD');

    const allowedMe = await request(app)
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${appLogin.body.accessToken}`);
    expect(allowedMe.status).toBe(200);
    expect(allowedMe.body.profile.rollNo).toBe('OSQ-0001');

    // Student changes password
    const changePw = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${appLogin.body.accessToken}`)
      .send({ currentPassword: tempPw, newPassword: 'StudentNewPassword123' });
    expect(changePw.status).toBe(200);

    // Re-login with new password and refresh via JSON body
    const login2 = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'OSQ-0001', password: 'StudentNewPassword123', client: 'app' });
    expect(login2.status).toBe(200);
    expect(login2.body.user.mustChangePassword).toBe(false);

    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: login2.body.refreshToken, client: 'app' });
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.accessToken).toBeTruthy();
    expect(refreshRes.body.refreshToken).toBeTruthy();

    // Disable app login revokes access
    const disableRes = await request(app)
      .post(`/api/v1/students/${student1._id}/app-login/disable`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(disableRes.status).toBe(200);

    const afterDisable = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'OSQ-0001', password: 'StudentNewPassword123', client: 'app' });
    expect(afterDisable.status).toBe(403);
  });

  test('student isolation, pending payment submission, over-balance rejection, and admin approval view', async () => {
    const { adminToken, student1, student2 } = await seedWorld();

    const s1Creds = await request(app)
      .post(`/api/v1/students/${student1._id}/app-login`)
      .set('Authorization', `Bearer ${adminToken}`);
    const s1Login = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'OSQ-0001', password: s1Creds.body.temporaryPassword, client: 'app' });
    await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${s1Login.body.accessToken}`)
      .send({
        currentPassword: s1Creds.body.temporaryPassword,
        newPassword: 'Student1Password',
      });
    const s1Auth = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'OSQ-0001', password: 'Student1Password', client: 'app' });
    const s1Token = s1Auth.body.accessToken;

    const v1 = await models.FeeVoucher.create({
      voucherNo: 'OSQ-2026-00001',
      studentId: student1._id,
      month: '2026-12',
      total: 8000,
      paidAmount: 0,
      dueDate: new Date('2026-12-10T18:59:59Z'),
      status: 'unpaid',
    });
    const v2 = await models.FeeVoucher.create({
      voucherNo: 'OSQ-2026-00002',
      studentId: student2._id,
      month: '2026-12',
      total: 8000,
      paidAmount: 0,
      dueDate: new Date('2026-12-10T18:59:59Z'),
      status: 'unpaid',
    });

    // Student 1 cannot read Student 2's voucher PDF
    const otherPdf = await request(app)
      .get(`/api/v1/me/vouchers/${v2._id}/pdf`)
      .set('Authorization', `Bearer ${s1Token}`);
    expect(otherPdf.status).toBe(404);

    // Over-balance payment rejected
    const overPay = await request(app)
      .post('/api/v1/me/payments')
      .set('Authorization', `Bearer ${s1Token}`)
      .send({
        voucherId: v1._id.toString(),
        amount: 9000,
        method: 'jazzcash',
        transactionId: 'JC-OVER-1',
      });
    expect(overPay.status).toBe(400);

    // Valid payment creates pending payment visible to admin
    const validPay = await request(app)
      .post('/api/v1/me/payments')
      .set('Authorization', `Bearer ${s1Token}`)
      .send({
        voucherId: v1._id.toString(),
        amount: 5000,
        method: 'jazzcash',
        transactionId: 'JC-VALID-1',
      });
    expect(validPay.status).toBe(201);
    expect(validPay.body.payment.status).toBe('pending');

    const adminPending = await request(app)
      .get('/api/v1/fees/payments?status=pending')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminPending.status).toBe(200);
    expect(adminPending.body.items).toHaveLength(1);
    expect(adminPending.body.items[0].transactionId).toBe('JC-VALID-1');
  });

  test('teacher app login, ownership (404), 403 on admin routes, and marks validation (35/100 ok, 105/100 rejected)', async () => {
    const { adminToken, batch1, batch2, student1 } = await seedWorld();

    // Teacher logs in on app using employeeId
    const tLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'OSQ-T-001', password: 'Password123!', client: 'app' });
    expect(tLogin.status).toBe(200);
    const tToken = tLogin.body.accessToken;

    // Teacher blocked from admin endpoints (403)
    const adminRouteAttempt = await request(app)
      .get('/api/v1/students')
      .set('Authorization', `Bearer ${tToken}`);
    expect(adminRouteAttempt.status).toBe(403);

    // Teacher accesses own /me/home, /me/salary, /teacher/batches
    const tHome = await request(app)
      .get('/api/v1/me/home')
      .set('Authorization', `Bearer ${tToken}`);
    expect(tHome.status).toBe(200);
    expect(tHome.body.batchCount).toBe(1);

    const tBatches = await request(app)
      .get('/api/v1/teacher/batches')
      .set('Authorization', `Bearer ${tToken}`);
    expect(tBatches.status).toBe(200);
    expect(tBatches.body.items).toHaveLength(1);

    // Teacher gets 404 on another teacher's batch
    const otherBatchStudents = await request(app)
      .get(`/api/v1/teacher/batches/${batch2._id}/students`)
      .set('Authorization', `Bearer ${tToken}`);
    expect(otherBatchStudents.status).toBe(404);

    // Own batch students hides email/address/discount/dob
    const ownStudents = await request(app)
      .get(`/api/v1/teacher/batches/${batch1._id}/students`)
      .set('Authorization', `Bearer ${tToken}`);
    expect(ownStudents.status).toBe(200);
    expect(ownStudents.body.items[0].email).toBeUndefined();
    expect(ownStudents.body.items[0].address).toBeUndefined();

    // Marks above total (105/100) rejected
    const badMarks = await request(app)
      .post(`/api/v1/teacher/batches/${batch1._id}/marks`)
      .set('Authorization', `Bearer ${tToken}`)
      .send({
        title: 'Monthly Test 1',
        totalMarks: 100,
        date: '2026-12-06',
        entries: [{ studentId: student1._id.toString(), obtainedMarks: 105 }],
      });
    expect(badMarks.status).toBe(400);

    // Marks 35/100 accepted
    const goodMarks = await request(app)
      .post(`/api/v1/teacher/batches/${batch1._id}/marks`)
      .set('Authorization', `Bearer ${tToken}`)
      .send({
        title: 'Monthly Test 1',
        totalMarks: 100,
        date: '2026-12-06',
        entries: [{ studentId: student1._id.toString(), obtainedMarks: 35 }],
      });
    expect(goodMarks.status).toBe(201);
    expect(goodMarks.body.items[0].obtainedMarks).toBe(35);

    // Student sees marks with percentage 35
    const s1Creds = await request(app)
      .post(`/api/v1/students/${student1._id}/app-login`)
      .set('Authorization', `Bearer ${adminToken}`);
    const s1Login = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'OSQ-0001', password: s1Creds.body.temporaryPassword, client: 'app' });
    await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${s1Login.body.accessToken}`)
      .send({ currentPassword: s1Creds.body.temporaryPassword, newPassword: 'StudentNewPassword' });
    const s1Auth = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'OSQ-0001', password: 'StudentNewPassword', client: 'app' });

    const sMarks = await request(app)
      .get('/api/v1/me/marks')
      .set('Authorization', `Bearer ${s1Auth.body.accessToken}`);
    expect(sMarks.status).toBe(200);
    expect(sMarks.body.items[0].percentage).toBe(35);
  });

  test('teacher app-login lifecycle: create, login by employeeId/email, mustChangePassword, reset, disable, role blocks, and no secret leaks', async () => {
    const { adminToken, student1 } = await seedWorld();

    // Create a fresh teacher via API (simulates real admin flow where loginId is not yet set)
    const created = await request(app)
      .post('/api/v1/teachers')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: 'OSQ-T-003',
        fullName: 'Teacher Nadia',
        email: 'nadia@osqure.edu',
        phone: '03009998877',
        monthlySalary: 45000,
        status: 'active',
      });
    expect(created.status).toBe(201);
    const tId = created.body.teacher._id;
    const empId = created.body.teacher.employeeId;

    // Before app-login creation, GET /teachers/:id reports appLogin.exists = false
    const beforeGet = await request(app)
      .get(`/api/v1/teachers/${tId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(beforeGet.status).toBe(200);
    expect(beforeGet.body.appLogin.exists).toBe(false);

    // Admin creates teacher app login and receives temp password once
    const createRes = await request(app)
      .post(`/api/v1/teachers/${tId}/app-login`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(createRes.status).toBe(201);
    expect(createRes.body.loginId).toBe(empId);
    expect(createRes.body.mustChangePassword).toBe(true);
    const tempPass = createRes.body.temporaryPassword;
    expect(tempPass).toBeTruthy();

    // Duplicate create while active returns 409
    const dupRes = await request(app)
      .post(`/api/v1/teachers/${tId}/app-login`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dupRes.status).toBe(409);

    // Later GET /teachers/:id never exposes temporaryPassword
    const afterGet = await request(app)
      .get(`/api/v1/teachers/${tId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(afterGet.status).toBe(200);
    expect(afterGet.body.appLogin.exists).toBe(true);
    expect(afterGet.body.appLogin.status).toBe('active');
    expect(JSON.stringify(afterGet.body)).not.toContain(tempPass);

    // Audit log never contains temporaryPassword
    const createAudit = await models.AuditLog.findOne({
      action: 'TEACHER_APP_LOGIN_CREATED',
      entityId: tId.toString(),
    }).lean();
    expect(createAudit).toBeTruthy();
    expect(JSON.stringify(createAudit)).not.toContain(tempPass);

    // Teacher logs in on app by employeeId (case-insensitive) -> MUST_CHANGE_PASSWORD gate
    const loginByEmp = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: empId.toLowerCase(), password: tempPass, client: 'app' });
    expect(loginByEmp.status).toBe(200);
    expect(loginByEmp.body.user.mustChangePassword).toBe(true);

    const gated = await request(app)
      .get('/api/v1/me/home')
      .set('Authorization', `Bearer ${loginByEmp.body.accessToken}`);
    expect(gated.status).toBe(403);
    expect(gated.body.error.code).toBe('MUST_CHANGE_PASSWORD');

    // Teacher logs in on app by email as well
    const loginByEmail = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'NADIA@osqure.edu', password: tempPass, client: 'app' });
    expect(loginByEmail.status).toBe(200);
    expect(loginByEmail.body.refreshToken).toBeTruthy();

    // Teacher changes password
    const changePw = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${loginByEmail.body.accessToken}`)
      .send({ currentPassword: tempPass, newPassword: 'NadiaNewPassword1' });
    expect(changePw.status).toBe(200);

    // Admin resets teacher app password -> revokes old sessions
    const oldLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: empId, password: 'NadiaNewPassword1', client: 'app' });
    expect(oldLogin.status).toBe(200);

    const resetRes = await request(app)
      .post(`/api/v1/teachers/${tId}/app-login/reset`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(resetRes.status).toBe(200);
    const resetPass = resetRes.body.temporaryPassword;
    expect(resetPass).toBeTruthy();
    expect(resetPass).not.toBe(tempPass);

    // Old refresh token is revoked
    const oldRefresh = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: oldLogin.body.refreshToken, client: 'app' });
    expect(oldRefresh.status).toBe(401);

    // Audit log for reset never contains resetPass
    const resetAudit = await models.AuditLog.findOne({
      action: 'TEACHER_APP_LOGIN_RESET',
      entityId: tId.toString(),
    }).lean();
    expect(resetAudit).toBeTruthy();
    expect(JSON.stringify(resetAudit)).not.toContain(resetPass);

    // Disable blocks login
    const disableRes = await request(app)
      .post(`/api/v1/teachers/${tId}/app-login/disable`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(disableRes.status).toBe(200);
    expect(disableRes.body.status).toBe('disabled');

    const disabledLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: empId, password: resetPass, client: 'app' });
    expect(disabledLogin.status).toBe(403);

    // Student cannot log in with client "web"; admin cannot log in with client "app"
    const s1Creds = await request(app)
      .post(`/api/v1/students/${student1._id}/app-login`)
      .set('Authorization', `Bearer ${adminToken}`);
    const studentWeb = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'OSQ-0001', password: s1Creds.body.temporaryPassword, client: 'web' });
    expect(studentWeb.status).toBe(401);

    const adminApp = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'owner@osqure.edu', password: 'Password123!', client: 'app' });
    expect(adminApp.status).toBe(401);
  });
});
