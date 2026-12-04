const jwt = require('jsonwebtoken');
const env = require('../config/env');

const ACCESS_TOKEN_TTL = '15m';
const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const REFRESH_COOKIE_NAME = 'osqure_refresh_token';

function signAccessToken(user) {
  if (!env.jwtAccessSecret) {
    throw new Error('JWT_ACCESS_SECRET is not configured.');
  }
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      permissions: user.permissions || [],
    },
    env.jwtAccessSecret,
    { expiresIn: ACCESS_TOKEN_TTL }
  );
}

function verifyAccessToken(token) {
  if (!env.jwtAccessSecret) {
    throw new Error('JWT_ACCESS_SECRET is not configured.');
  }
  return jwt.verify(token, env.jwtAccessSecret);
}

function getRefreshCookieOptions() {
  const isProd = env.nodeEnv === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
    maxAge: REFRESH_TOKEN_TTL_MS,
  };
}

function getClearCookieOptions() {
  const isProd = env.nodeEnv === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
  };
}

module.exports = {
  ACCESS_TOKEN_TTL,
  REFRESH_TOKEN_TTL_MS,
  REFRESH_COOKIE_NAME,
  signAccessToken,
  verifyAccessToken,
  getRefreshCookieOptions,
  getClearCookieOptions,
};
