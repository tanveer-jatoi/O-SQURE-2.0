const {
  REFRESH_COOKIE_NAME,
  getRefreshCookieOptions,
  getClearCookieOptions,
} = require('../utils/tokens');
const authService = require('../services/auth');

async function login(req, res, next) {
  try {
    const client = req.body.client || 'web';
    const result = await authService.loginUser({
      identifier: req.body.identifier,
      email: req.body.email,
      password: req.body.password,
      client,
      req,
    });

    if (client === 'app') {
      return res.status(200).json({
        accessToken: result.accessToken,
        refreshToken: result.rawRefreshToken,
        user: result.user,
      });
    }

    res.cookie(REFRESH_COOKIE_NAME, result.rawRefreshToken, getRefreshCookieOptions());
    return res.status(200).json({
      accessToken: result.accessToken,
      user: result.user,
    });
  } catch (err) {
    return next(err);
  }
}

async function refresh(req, res, next) {
  const isApp = req.body?.client === 'app' || Boolean(req.body?.refreshToken);
  try {
    const rawToken = isApp ? req.body?.refreshToken : req.cookies?.[REFRESH_COOKIE_NAME];
    const result = await authService.rotateRefreshToken({ rawToken, req });

    if (isApp) {
      return res.status(200).json({
        accessToken: result.accessToken,
        refreshToken: result.rawRefreshToken,
        user: result.user,
      });
    }

    res.cookie(REFRESH_COOKIE_NAME, result.rawRefreshToken, getRefreshCookieOptions());
    return res.status(200).json({
      accessToken: result.accessToken,
      user: result.user,
    });
  } catch (err) {
    if (!isApp) {
      res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
    }
    return next(err);
  }
}

async function logout(req, res, next) {
  try {
    const isApp = req.body?.client === 'app' || Boolean(req.body?.refreshToken);
    const rawToken = isApp ? req.body?.refreshToken : req.cookies?.[REFRESH_COOKIE_NAME];
    await authService.logoutUser({ rawToken, req });
    if (!isApp) {
      res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
    }
    return res.status(200).json({ message: 'Logged out' });
  } catch (err) {
    return next(err);
  }
}

function me(req, res) {
  return res.status(200).json({
    user: authService.serializeUser(req.user),
  });
}

async function forgotPassword(req, res, next) {
  try {
    await authService.requestPasswordReset({ email: req.body.email, req });
    return res.status(200).json({
      message: 'If this email exists, a reset link has been sent.',
    });
  } catch (err) {
    return next(err);
  }
}

async function resetPassword(req, res, next) {
  try {
    await authService.resetPassword({
      token: req.body.token,
      newPassword: req.body.newPassword,
      req,
    });
    res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
    return res.status(200).json({ message: 'Password has been reset successfully.' });
  } catch (err) {
    return next(err);
  }
}

async function changePassword(req, res, next) {
  try {
    await authService.changePassword({
      userId: req.user._id,
      currentPassword: req.body.currentPassword,
      newPassword: req.body.newPassword,
      req,
    });
    res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
    return res.status(200).json({ message: 'Password changed successfully.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  login,
  refresh,
  logout,
  me,
  forgotPassword,
  resetPassword,
  changePassword,
};
