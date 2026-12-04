const express = require('express');
const { getDbStatus } = require('../config/db');

const router = express.Router();

router.get('/', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'osqure-api',
    db: getDbStatus(),
    timezone: process.env.TZ || 'Asia/Karachi',
    timestamp: new Date().toISOString(),
  });
});

module.exports = router;
