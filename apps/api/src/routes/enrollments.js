const express = require('express');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const requirePermission = require('../middleware/requirePermission');
const AppError = require('../utils/appError');
const { Enrollment } = require('../models');

const router = express.Router();

router.use(auth, requireRole('admin'), requirePermission('batches'));

router.post('/:id/leave', async (req, res, next) => {
  try {
    const enrollment = await Enrollment.findById(req.params.id);
    if (!enrollment) {
      return next(new AppError('Enrollment not found', 404, 'NOT_FOUND'));
    }
    if (enrollment.status !== 'active') {
      return next(new AppError('Enrollment is not active', 400, 'ENROLLMENT_NOT_ACTIVE'));
    }

    enrollment.status = 'left';
    enrollment.leftAt = new Date();
    await enrollment.save();

    await req.audit({
      action: 'ENROLLMENT_LEFT',
      entityType: 'Enrollment',
      entityId: enrollment._id,
      after: { status: 'left', leftAt: enrollment.leftAt },
    });

    return res.status(200).json({ enrollment });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
