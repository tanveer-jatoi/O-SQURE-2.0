const express = require('express');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const requirePermission = require('../middleware/requirePermission');
const validate = require('../middleware/validate');
const AppError = require('../utils/appError');
const { hashPassword } = require('../utils/hash');
const { User, RefreshToken } = require('../models');
const {
  createUserSchema,
  updateUserSchema,
  adminResetPasswordSchema,
  listUsersQuerySchema,
} = require('../validators/users');

const router = express.Router();

const TEACHER_DEFAULT_PERMISSIONS = ['attendance', 'batches'];

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

router.use(auth, requireRole('admin'), requirePermission('settings'));

router.get('/', validate(listUsersQuerySchema, 'query'), async (req, res, next) => {
  try {
    const { page, limit, q, role, status } = req.query;
    const filter = {};
    if (role) filter.role = role;
    if (status) filter.status = status;

    const applySearch = (query) => {
      if (!q) return query;
      const regex = new RegExp(escapeRegex(q), 'i');
      return query.or([{ fullName: regex }, { email: regex }, { phone: regex }]);
    };

    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      applySearch(User.find(filter)).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      applySearch(User.countDocuments(filter)),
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

router.post('/', validate(createUserSchema), async (req, res, next) => {
  try {
    const { fullName, email, phone, password, role, permissions } = req.body;
    const passwordHash = await hashPassword(password);

    const assignedPermissions =
      permissions !== undefined
        ? permissions
        : role === 'teacher'
          ? TEACHER_DEFAULT_PERMISSIONS
          : [];

    const user = await User.create({
      fullName,
      email: email.trim().toLowerCase(),
      phone: phone || undefined,
      passwordHash,
      role,
      permissions: assignedPermissions,
      status: 'active',
    });

    await req.audit({
      action: 'USER_CREATED',
      entityType: 'User',
      entityId: user._id,
      after: { email: user.email, role: user.role, permissions: user.permissions },
    });

    const clean = user.toObject();
    delete clean.passwordHash;
    return res.status(201).json({ user: clean });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id).lean();
    if (!user) {
      return next(new AppError('User not found', 404, 'NOT_FOUND'));
    }
    return res.status(200).json({ user });
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id', validate(updateUserSchema), async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return next(new AppError('User not found', 404, 'NOT_FOUND'));
    }

    const before = {
      role: user.role,
      status: user.status,
      permissions: user.permissions,
    };

    const allowedFields = ['fullName', 'phone', 'role', 'status', 'permissions'];
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        user[field] = req.body[field];
      }
    }

    if (req.body.status === 'active') {
      user.failedLoginCount = 0;
      user.lockUntil = null;
    }

    await user.save();

    if (req.body.status === 'disabled') {
      await RefreshToken.updateMany(
        { userId: user._id, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
    }

    await req.audit({
      action: 'USER_UPDATED',
      entityType: 'User',
      entityId: user._id,
      before,
      after: {
        role: user.role,
        status: user.status,
        permissions: user.permissions,
      },
    });

    return res.status(200).json({ user });
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/reset-password', validate(adminResetPasswordSchema), async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id).select('+passwordHash');
    if (!user) {
      return next(new AppError('User not found', 404, 'NOT_FOUND'));
    }

    user.passwordHash = await hashPassword(req.body.newPassword);
    user.mustChangePassword = true;
    user.failedLoginCount = 0;
    user.lockUntil = null;
    if (user.status === 'locked') {
      user.status = 'active';
    }
    await user.save();

    await RefreshToken.updateMany(
      { userId: user._id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    await req.audit({
      action: 'USER_PASSWORD_RESET_BY_ADMIN',
      entityType: 'User',
      entityId: user._id,
    });

    return res.status(200).json({ message: 'User password has been reset.' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
