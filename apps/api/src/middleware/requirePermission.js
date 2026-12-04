const AppError = require('../utils/appError');
const { recordAuditLog } = require('./audit');

function requirePermission(...requiredSections) {
  return async (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }

    const userPermissions = Array.isArray(req.user.permissions) ? req.user.permissions : [];
    const hasWildcard = userPermissions.includes('*');
    const hasSection = requiredSections.some((section) => userPermissions.includes(section));

    if (!hasWildcard && !hasSection) {
      await recordAuditLog({
        actorId: req.user._id,
        role: req.user.role,
        action: 'ACCESS_DENIED_PERMISSION',
        entityType: 'Route',
        entityId: `${req.method} ${req.originalUrl}`,
        after: { requiredPermissions: requiredSections },
        req,
      });
      return next(
        new AppError('Forbidden: missing required permission', 403, 'FORBIDDEN_PERMISSION')
      );
    }

    return next();
  };
}

module.exports = requirePermission;
