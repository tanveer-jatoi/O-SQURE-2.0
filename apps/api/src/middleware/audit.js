const { AuditLog } = require('../models');

async function recordAuditLog({
  actorId = null,
  role = null,
  action,
  entityType,
  entityId = null,
  before = null,
  after = null,
  req = null,
}) {
  try {
    const rawUserAgent = req ? req.get('user-agent') : null;
    await AuditLog.create({
      actorId,
      role,
      action,
      entityType,
      entityId: entityId ? String(entityId) : null,
      before,
      after,
      ip: req ? req.ip || null : null,
      userAgent: rawUserAgent ? rawUserAgent.slice(0, 150) : null,
    });
  } catch (err) {
    console.error('[AUDIT_LOG_ERROR]', err.message);
  }
}

function attachAudit(req, _res, next) {
  req.audit = ({ action, entityType, entityId = null, before = null, after = null }) =>
    recordAuditLog({
      actorId: req.user ? req.user._id : null,
      role: req.user ? req.user.role : null,
      action,
      entityType,
      entityId,
      before,
      after,
      req,
    });
  return next();
}

module.exports = {
  recordAuditLog,
  attachAudit,
};
