const express = require('express');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { getDashboardSummary } = require('../services/dashboard');

const router = express.Router();

router.get('/summary', auth, requireRole('admin'), async (_req, res, next) => {
  try {
    const summary = await getDashboardSummary();
    return res.status(200).json(summary);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
