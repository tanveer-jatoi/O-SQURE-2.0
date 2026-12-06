const AppError = require('../utils/appError');
const { verifyAccessToken } = require('../utils/tokens');
const { User } = require('../models');

function isExemptFromPasswordChange(req) {
  const fullPath = `${req.baseUrl || ''}${req.path || ''}`.replace(/\/$/, '');
  if (req.method === 'POST' && fullPath === '/api/v1/auth/change-password') return true;
  if (req.method === 'POST' && fullPath === '/api/v1/auth/logout') return true;
  if (req.method === 'GET' && fullPath === '/api/v1/me') return true;
  return false;
}

async function auth(req, res, next) {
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

    if (user.mustChangePassword && !isExemptFromPasswordChange(req)) {
      return res.status(403).json({
        code: 'MUST_CHANGE_PASSWORD',
        error: {
          code: 'MUST_CHANGE_PASSWORD',
          message: 'You must set a new password before continuing.',
        },
      });
    }

    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = auth;
