const rateLimit = require('express-rate-limit');
const env = require('../config/env');

function createLimiter({ windowMs, max, message, keyGenerator, skip }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: skip || (() => env.nodeEnv === 'test'),
    ...(keyGenerator ? { keyGenerator } : {}),
    handler: (_req, res) => {
      res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message,
        },
      });
    },
  });
}

const apiLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 300,
  message: 'Too many requests. Please slow down and try again shortly.',
});

const authLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Too many authentication requests. Please try again later.',
});

const forgotPasswordIpLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many password reset requests. Please try again later.',
});

const forgotPasswordEmailLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  keyGenerator: (req) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    return email || req.ip;
  },
  message: 'Too many password reset requests for this email. Please try again later.',
});

const paymentSubmitLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: 'Too many payment submissions. Please try again later.',
});

module.exports = {
  createLimiter,
  apiLimiter,
  authLimiter,
  forgotPasswordIpLimiter,
  forgotPasswordEmailLimiter,
  paymentSubmitLimiter,
};
