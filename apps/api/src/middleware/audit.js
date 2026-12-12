async function recordAuditLog() {
  return null;
}

function attachAuditHelper(req, _res, next) {
  req.audit = async () => null;
  next();
}

module.exports = {
  recordAuditLog,
  attachAuditHelper,
  attachAudit: attachAuditHelper,
};
