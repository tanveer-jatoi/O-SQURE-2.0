const AppError = require('../utils/appError');
const { verifyAccessToken } = require('../utils/tokens');
const { User } = require('../models');

async function auth(req, _res, next) {
  try {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }

    const token = header.slice(7).trim();
    if (!token) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      return next(new AppError('Invalid or expired access token', 401, 'INVALID_TOKEN'));
    }

    const user = await User.findById(payload.sub);
    if (!user || user.status !== 'active') {
      return next(new AppError('Account is inactive or unavailable', 401, 'UNAUTHORIZED'));
    }

    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = auth;
