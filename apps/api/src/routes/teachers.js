const crypto = require('crypto');
const express = require('express');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const requirePermission = require('../middleware/requirePermission');
const validate = require('../middleware/validate');
const AppError = require('../utils/appError');
const { hashPassword } = require('../utils/hash');
const { encryptCnic, generateRandomToken } = require('../utils/crypto');
const { User, Teacher, RefreshToken } = require('../models');
const { getNextSequence } = require('../services/counters');
const {
  createTeacherSchema,
  updateTeacherSchema,
  listTeachersQuerySchema,
} = require('../validators/teachers');

const router = express.Router();

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

router.use(auth, requireRole('admin'), requirePermission('teachers'));

router.get('/', validate(listTeachersQuerySchema, 'query'), async (req, res, next) => {
  try {
    const { page, limit, q, status } = req.query;
    const filter = {};
    if (status) filter.status = status;

    const applySearch = (query) => {
      if (!q) return query;
      const regex = new RegExp(escapeRegex(q), 'i');
      return query.or([{ employeeId: regex }, { fullName: regex }, { phone: regex }]);
    };

    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      applySearch(Teacher.find(filter))
        .populate('userId', 'email status permissions')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      applySearch(Teacher.countDocuments(filter)),
    ]);

    return res.status(200).json({
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/', validate(createTeacherSchema), async (req, res, next) => {
  try {
    const {
      employeeId: providedEmpId,
      fullName,
      email,
      phone,
      password,
      cnic,
      joiningDate,
      monthlySalary,
      permissions,
      status,
    } = req.body;

    let cnicData = { cnicEncrypted: null, cnicLast4: null };
    if (cnic) {
      try {
        cnicData = encryptCnic(cnic);
      } catch (err) {
        return next(new AppError(err.message, 400, 'INVALID_CNIC'));
      }
    }

    const employeeId =
      providedEmpId ||
      `OSQ-T-${String(await getNextSequence('teacherEmployeeId')).padStart(3, '0')}`;

    const rawPassword = password || generateRandomToken(12);
    const passwordHash = await hashPassword(rawPassword);

    const user = await User.create({
      fullName,
      email: email.trim().toLowerCase(),
      phone,
      passwordHash,
      role: 'teacher',
      permissions: permissions || ['attendance', 'batches'],
      status: status === 'active' ? 'active' : 'disabled',
      mustChangePassword: !password,
    });

    let teacher;
    try {
      teacher = await Teacher.create({
        userId: user._id,
        employeeId,
        fullName,
        phone,
        cnicEncrypted: cnicData.cnicEncrypted,
        cnicLast4: cnicData.cnicLast4,
        joiningDate: joiningDate ? new Date(joiningDate) : new Date(),
        monthlySalary,
        status,
      });
    } catch (err) {
      await User.deleteOne({ _id: user._id });
      return next(err);
    }

    await req.audit({
      action: 'TEACHER_CREATED',
      entityType: 'Teacher',
      entityId: teacher._id,
      after: { employeeId: teacher.employeeId, fullName: teacher.fullName },
    });

    const cleanTeacher = teacher.toObject();
    delete cleanTeacher.cnicEncrypted;

    return res.status(201).json({ teacher: cleanTeacher });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const teacher = await Teacher.findById(req.params.id)
      .populate('userId', 'email status permissions loginId mustChangePassword')
      .lean();
    if (!teacher) {
      return next(new AppError('Teacher not found', 404, 'NOT_FOUND'));
    }

    const linkedUser = teacher.userId && typeof teacher.userId === 'object' ? teacher.userId : null;
    const hasLogin = Boolean(linkedUser && linkedUser.loginId);
    const appLogin = hasLogin
      ? {
          exists: true,
          status: linkedUser.status,
          mustChangePassword: Boolean(linkedUser.mustChangePassword),
          loginId: linkedUser.loginId,
        }
      : {
          exists: false,
          status: null,
          mustChangePassword: false,
          loginId: teacher.employeeId,
        };

    return res.status(200).json({ teacher, appLogin });
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id', validate(updateTeacherSchema), async (req, res, next) => {
  try {
    const teacher = await Teacher.findById(req.params.id);
    if (!teacher) {
      return next(new AppError('Teacher not found', 404, 'NOT_FOUND'));
    }

    const before = {
      fullName: teacher.fullName,
      phone: teacher.phone,
      monthlySalary: teacher.monthlySalary,
      status: teacher.status,
      cnicLast4: teacher.cnicLast4,
    };

    if (req.body.cnic) {
      try {
        const cnicData = encryptCnic(req.body.cnic);
        teacher.cnicEncrypted = cnicData.cnicEncrypted;
        teacher.cnicLast4 = cnicData.cnicLast4;
      } catch (err) {
        return next(new AppError(err.message, 400, 'INVALID_CNIC'));
      }
    }

    const fields = ['fullName', 'phone', 'monthlySalary', 'status'];
    for (const field of fields) {
      if (req.body[field] !== undefined) {
        teacher[field] = req.body[field];
      }
    }
    if (req.body.joiningDate !== undefined) {
      teacher.joiningDate = new Date(req.body.joiningDate);
    }

    await teacher.save();

    if (req.body.status !== undefined) {
      await User.updateOne(
        { _id: teacher.userId },
        { $set: { status: req.body.status === 'active' ? 'active' : 'disabled' } }
      );
    }

    await req.audit({
      action: 'TEACHER_UPDATED',
      entityType: 'Teacher',
      entityId: teacher._id,
      before,
      after: {
        fullName: teacher.fullName,
        phone: teacher.phone,
        monthlySalary: teacher.monthlySalary,
        status: teacher.status,
        cnicLast4: teacher.cnicLast4,
      },
    });

    const clean = teacher.toObject();
    delete clean.cnicEncrypted;
    return res.status(200).json({ teacher: clean });
  } catch (err) {
    return next(err);
  }
});

function generateTempPassword() {
  return crypto.randomBytes(9).toString('base64url').slice(0, 10);
}

router.post('/:id/app-login', async (req, res, next) => {
  try {
    const teacher = await Teacher.findById(req.params.id);
    if (!teacher) {
      return next(new AppError('Teacher not found', 404, 'NOT_FOUND'));
    }

    let appUser = teacher.userId ? await User.findById(teacher.userId) : null;
    if (appUser && appUser.status === 'active' && appUser.loginId) {
      return next(new AppError('App login already exists for this teacher', 409, 'APP_LOGIN_EXISTS'));
    }

    const tempPassword = generateTempPassword();
    const passwordHash = await hashPassword(tempPassword);

    if (appUser) {
      appUser.loginId = teacher.employeeId;
      appUser.passwordHash = passwordHash;
      appUser.role = 'teacher';
      appUser.status = 'active';
      appUser.mustChangePassword = true;
      appUser.failedLoginCount = 0;
      appUser.lockUntil = null;
      await appUser.save();
    } else {
      const fallbackEmail =
        typeof req.body?.email === 'string' && req.body.email.trim()
          ? req.body.email.trim().toLowerCase()
          : `${teacher.employeeId.toLowerCase()}@teacher.osqure.local`;
      appUser = await User.create({
        fullName: teacher.fullName,
        loginId: teacher.employeeId,
        email: fallbackEmail,
        phone: teacher.phone,
        passwordHash,
        role: 'teacher',
        permissions: ['attendance', 'batches'],
        status: 'active',
        mustChangePassword: true,
      });
      teacher.userId = appUser._id;
      await teacher.save();
    }

    await req.audit({
      action: 'TEACHER_APP_LOGIN_CREATED',
      entityType: 'Teacher',
      entityId: teacher._id,
      after: { employeeId: teacher.employeeId, userId: appUser._id.toString() },
    });

    return res.status(201).json({
      loginId: teacher.employeeId,
      temporaryPassword: tempPassword,
      mustChangePassword: true,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/app-login/reset', async (req, res, next) => {
  try {
    const teacher = await Teacher.findById(req.params.id);
    if (!teacher || !teacher.userId) {
      return next(new AppError('App login not found for this teacher', 404, 'NOT_FOUND'));
    }

    const appUser = await User.findById(teacher.userId).select('+passwordHash');
    if (!appUser) {
      return next(new AppError('App login not found', 404, 'NOT_FOUND'));
    }

    const tempPassword = generateTempPassword();
    appUser.loginId = appUser.loginId || teacher.employeeId;
    appUser.passwordHash = await hashPassword(tempPassword);
    appUser.mustChangePassword = true;
    appUser.status = 'active';
    appUser.failedLoginCount = 0;
    appUser.lockUntil = null;
    await appUser.save();

    await RefreshToken.updateMany(
      { userId: appUser._id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    await req.audit({
      action: 'TEACHER_APP_LOGIN_RESET',
      entityType: 'Teacher',
      entityId: teacher._id,
      after: { employeeId: teacher.employeeId },
    });

    return res.status(200).json({
      loginId: teacher.employeeId,
      temporaryPassword: tempPassword,
      mustChangePassword: true,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/app-login/disable', async (req, res, next) => {
  try {
    const teacher = await Teacher.findById(req.params.id);
    if (!teacher || !teacher.userId) {
      return next(new AppError('App login not found for this teacher', 404, 'NOT_FOUND'));
    }

    const appUser = await User.findById(teacher.userId);
    if (!appUser) {
      return next(new AppError('App login not found', 404, 'NOT_FOUND'));
    }

    appUser.status = 'disabled';
    await appUser.save();

    await RefreshToken.updateMany(
      { userId: appUser._id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    await req.audit({
      action: 'TEACHER_APP_LOGIN_DISABLED',
      entityType: 'Teacher',
      entityId: teacher._id,
      after: { employeeId: teacher.employeeId, status: 'disabled' },
    });

    return res.status(200).json({ status: 'disabled' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
