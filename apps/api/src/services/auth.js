const env = require('../config/env');
const AppError = require('../utils/appError');
const { hashPassword, verifyPassword } = require('../utils/hash');
const { sha256, generateRandomToken, generateFamilyId } = require('../utils/crypto');
const { signAccessToken, REFRESH_TOKEN_TTL_MS } = require('../utils/tokens');
const { User, Teacher, RefreshToken, PasswordReset } = require('../models');
const { recordAuditLog } = require('../middleware/audit');
const { sendPasswordResetEmail, sendPasswordChangedEmail } = require('./email');

const MAX_FAILED_LOGINS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;
const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;

function serializeUser(user) {
  return {
    id: user._id.toString(),
    fullName: user.fullName,
    email: user.email || null,
    loginId: user.loginId || null,
    phone: user.phone || null,
    role: user.role,
    permissions: user.permissions || [],
    status: user.status,
    mustChangePassword: Boolean(user.mustChangePassword),
    lastLoginAt: user.lastLoginAt || null,
  };
}

async function issueSessionTokens(user, familyId, req) {
  const accessToken = signAccessToken(user);
  const rawRefreshToken = generateRandomToken(48);
  const tokenHash = sha256(rawRefreshToken);

  await RefreshToken.create({
    userId: user._id,
    tokenHash,
    family: familyId || generateFamilyId(),
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    userAgent: req ? req.get('user-agent') || null : null,
    ip: req ? req.ip || null : null,
  });

  return { accessToken, rawRefreshToken };
}

async function findUserForLogin({ rawIdentifier, client }) {
  const trimmed = String(rawIdentifier || '').trim();
  const lower = trimmed.toLowerCase();

  if (client === 'web') {
    const user = await User.findOne({ email: lower }).select('+passwordHash');
    if (!user || user.role === 'student') return null;
    return user;
  }

  // client === 'app': student (loginId = rollNo) or teacher (email or employeeId)
  const byLoginId = await User.findOne({ loginId: trimmed })
    .collation({ locale: 'en', strength: 2 })
    .select('+passwordHash');
  if (byLoginId && byLoginId.role === 'student') {
    return byLoginId;
  }

  const byEmail = await User.findOne({ email: lower }).select('+passwordHash');
  if (byEmail && byEmail.role === 'teacher') {
    return byEmail;
  }

  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const teacher = await Teacher.findOne({ employeeId: new RegExp(`^${escaped}$`, 'i') })
    .select('userId')
    .lean();
  if (teacher) {
    const byTeacherId = await User.findById(teacher.userId).select('+passwordHash');
    if (byTeacherId && byTeacherId.role === 'teacher') {
      return byTeacherId;
    }
  }

  return null;
}

async function loginUser({ identifier, email, password, client = 'web', req }) {
  const rawIdentifier = (identifier || email || '').trim();
  const user = await findUserForLogin({ rawIdentifier, client });

  if (!user) {
    await recordAuditLog({
      action: 'LOGIN_FAILED',
      entityType: 'Auth',
      after: { identifier: rawIdentifier.toLowerCase(), client, reason: 'USER_NOT_FOUND' },
      req,
    });
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  if (user.status === 'disabled') {
    await recordAuditLog({
      actorId: user._id,
      role: user.role,
      action: 'LOGIN_FAILED',
      entityType: 'Auth',
      entityId: user._id,
      after: { reason: 'ACCOUNT_DISABLED' },
      req,
    });
    throw new AppError('Account is disabled', 403, 'ACCOUNT_DISABLED');
  }

  const now = new Date();
  if (user.lockUntil && user.lockUntil > now) {
    await recordAuditLog({
      actorId: user._id,
      role: user.role,
      action: 'LOGIN_BLOCKED_LOCKED',
      entityType: 'Auth',
      entityId: user._id,
      req,
    });
    throw new AppError('Too many attempts. Try again in 15 minutes.', 423, 'ACCOUNT_LOCKED');
  }

  if (user.lockUntil && user.lockUntil <= now) {
    user.failedLoginCount = 0;
    user.lockUntil = null;
    if (user.status === 'locked') {
      user.status = 'active';
    }
  }

  const isPasswordValid = await verifyPassword(user.passwordHash, password);
  if (!isPasswordValid) {
    user.failedLoginCount = (user.failedLoginCount || 0) + 1;

    if (user.failedLoginCount >= MAX_FAILED_LOGINS) {
      user.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
      user.status = 'locked';
      await user.save();

      await recordAuditLog({
        actorId: user._id,
        role: user.role,
        action: 'ACCOUNT_LOCKED',
        entityType: 'Auth',
        entityId: user._id,
        after: { failedLoginCount: user.failedLoginCount, lockUntil: user.lockUntil },
        req,
      });

      throw new AppError('Too many attempts. Try again in 15 minutes.', 423, 'ACCOUNT_LOCKED');
    }

    await user.save();
    await recordAuditLog({
      actorId: user._id,
      role: user.role,
      action: 'LOGIN_FAILED',
      entityType: 'Auth',
      entityId: user._id,
      after: { failedLoginCount: user.failedLoginCount },
      req,
    });

    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  user.failedLoginCount = 0;
  user.lockUntil = null;
  if (user.status === 'locked') {
    user.status = 'active';
  }
  user.lastLoginAt = new Date();
  await user.save();

  const { accessToken, rawRefreshToken } = await issueSessionTokens(user, null, req);

  await recordAuditLog({
    actorId: user._id,
    role: user.role,
    action: 'LOGIN_SUCCESS',
    entityType: 'Auth',
    entityId: user._id,
    req,
  });

  return {
    accessToken,
    rawRefreshToken,
    user: serializeUser(user),
  };
}

async function rotateRefreshToken({ rawToken, req }) {
  if (!rawToken) {
    throw new AppError('Refresh token missing', 401, 'REFRESH_TOKEN_MISSING');
  }

  const tokenHash = sha256(rawToken);
  const existing = await RefreshToken.findOne({ tokenHash });

  if (!existing) {
    throw new AppError('Invalid refresh token', 401, 'INVALID_REFRESH_TOKEN');
  }

  if (existing.revokedAt) {
    await RefreshToken.updateMany(
      { family: existing.family, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    await recordAuditLog({
      actorId: existing.userId,
      action: 'REFRESH_TOKEN_REUSE_DETECTED',
      entityType: 'Auth',
      entityId: existing.userId,
      after: { family: existing.family },
      req,
    });
    throw new AppError('Refresh token reuse detected', 401, 'REFRESH_TOKEN_REUSED');
  }

  if (existing.expiresAt <= new Date()) {
    existing.revokedAt = new Date();
    await existing.save();
    throw new AppError('Refresh token expired', 401, 'REFRESH_TOKEN_EXPIRED');
  }

  const user = await User.findById(existing.userId);
  if (!user || user.status !== 'active') {
    existing.revokedAt = new Date();
    await existing.save();
    throw new AppError('Account is inactive or unavailable', 401, 'UNAUTHORIZED');
  }

  existing.revokedAt = new Date();
  await existing.save();

  const { accessToken, rawRefreshToken: nextRefreshToken } = await issueSessionTokens(
    user,
    existing.family,
    req
  );

  return {
    accessToken,
    rawRefreshToken: nextRefreshToken,
    user: serializeUser(user),
  };
}

async function logoutUser({ rawToken, req }) {
  if (!rawToken) return;

  const tokenHash = sha256(rawToken);
  const existing = await RefreshToken.findOne({ tokenHash });
  if (existing && !existing.revokedAt) {
    existing.revokedAt = new Date();
    await existing.save();

    await recordAuditLog({
      actorId: existing.userId,
      action: 'LOGOUT',
      entityType: 'Auth',
      entityId: existing.userId,
      req,
    });
  }
}

async function requestPasswordReset({ email, req }) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail });

  if (!user || user.status === 'disabled') {
    return;
  }

  const rawToken = generateRandomToken(32);
  const tokenHash = sha256(rawToken);

  await PasswordReset.create({
    userId: user._id,
    tokenHash,
    expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
    ip: req ? req.ip || null : null,
  });

  const resetUrl = `${env.adminWebUrl.replace(/\/$/, '')}/reset-password?token=${rawToken}`;
  await sendPasswordResetEmail({
    to: user.email,
    fullName: user.fullName,
    resetUrl,
  });

  await recordAuditLog({
    actorId: user._id,
    role: user.role,
    action: 'PASSWORD_RESET_REQUESTED',
    entityType: 'Auth',
    entityId: user._id,
    req,
  });
}

async function resetPassword({ token, newPassword, req }) {
  const tokenHash = sha256(token);
  const resetDoc = await PasswordReset.findOne({
    tokenHash,
    usedAt: null,
  });

  if (!resetDoc || resetDoc.expiresAt <= new Date()) {
    throw new AppError('Invalid or expired password reset token', 400, 'INVALID_RESET_TOKEN');
  }

  const user = await User.findById(resetDoc.userId).select('+passwordHash');
  if (!user || user.status === 'disabled') {
    throw new AppError('Account is unavailable', 400, 'INVALID_RESET_TOKEN');
  }

  user.passwordHash = await hashPassword(newPassword);
  user.mustChangePassword = false;
  user.failedLoginCount = 0;
  user.lockUntil = null;
  if (user.status === 'locked') {
    user.status = 'active';
  }
  await user.save();

  resetDoc.usedAt = new Date();
  await resetDoc.save();

  await RefreshToken.updateMany(
    { userId: user._id, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );

  await sendPasswordChangedEmail({
    to: user.email,
    fullName: user.fullName,
  });

  await recordAuditLog({
    actorId: user._id,
    role: user.role,
    action: 'PASSWORD_RESET_COMPLETED',
    entityType: 'Auth',
    entityId: user._id,
    req,
  });
}

async function changePassword({ userId, currentPassword, newPassword, req }) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) {
    throw new AppError('User not found', 404, 'NOT_FOUND');
  }

  const isCurrentValid = await verifyPassword(user.passwordHash, currentPassword);
  if (!isCurrentValid) {
    throw new AppError('Current password is incorrect', 400, 'INVALID_CURRENT_PASSWORD');
  }

  user.passwordHash = await hashPassword(newPassword);
  user.mustChangePassword = false;
  await user.save();

  await RefreshToken.updateMany(
    { userId: user._id, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );

  await recordAuditLog({
    actorId: user._id,
    role: user.role,
    action: 'PASSWORD_CHANGED',
    entityType: 'Auth',
    entityId: user._id,
    req,
  });
}

module.exports = {
  serializeUser,
  loginUser,
  rotateRefreshToken,
  logoutUser,
  requestPasswordReset,
  resetPassword,
  changePassword,
};
