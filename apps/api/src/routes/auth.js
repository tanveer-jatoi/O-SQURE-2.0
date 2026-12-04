const express = require('express');
const auth = require('../middleware/auth');
const validate = require('../middleware/validate');
const {
  authLimiter,
  forgotPasswordIpLimiter,
  forgotPasswordEmailLimiter,
} = require('../middleware/rateLimit');
const {
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
} = require('../validators/auth');
const authController = require('../controllers/auth');

const router = express.Router();

router.post('/login', authLimiter, validate(loginSchema), authController.login);
router.post('/refresh', authLimiter, authController.refresh);
router.post('/logout', authController.logout);
router.get('/me', auth, authController.me);

router.post(
  '/forgot-password',
  forgotPasswordIpLimiter,
  validate(forgotPasswordSchema),
  forgotPasswordEmailLimiter,
  authController.forgotPassword
);
router.post(
  '/reset-password',
  authLimiter,
  validate(resetPasswordSchema),
  authController.resetPassword
);
router.post(
  '/change-password',
  auth,
  validate(changePasswordSchema),
  authController.changePassword
);

module.exports = router;
