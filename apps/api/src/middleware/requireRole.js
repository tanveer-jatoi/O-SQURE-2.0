const AppError = require('../utils/appError');
const { recordAuditLog } = require('./audit');

function requireRole(...allowedRoles) {
  return async (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      await recordAuditLog({
        actorId: req.user._id,
        role: req.user.role,
        action: 'ACCESS_DENIED_ROLE',
        entityType: 'Route',
        entityId: `${req.method} ${req.originalUrl}`,
        after: { requiredRoles: allowedRoles },
        req,
      });
      return next(new AppError('Forbidden: insufficient role', 403, 'FORBIDDEN_ROLE'));
    }

    return next();
  };
}

module.exports = requireRole;
