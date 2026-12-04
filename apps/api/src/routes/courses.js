const express = require('express');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const requirePermission = require('../middleware/requirePermission');
const validate = require('../middleware/validate');
const AppError = require('../utils/appError');
const { Course } = require('../models');
const { createCourseSchema, updateCourseSchema } = require('../validators/academics');

const router = express.Router();

router.use(auth);

router.get('/', requireRole('admin', 'teacher'), requirePermission('batches'), async (_req, res, next) => {
  try {
    const items = await Course.find().sort({ name: 1 }).lean();
    return res.status(200).json({ items });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/',
  requireRole('admin'),
  requirePermission('batches'),
  validate(createCourseSchema),
  async (req, res, next) => {
    try {
      const course = await Course.create(req.body);
      await req.audit({
        action: 'COURSE_CREATED',
        entityType: 'Course',
        entityId: course._id,
        after: { name: course.name, monthlyFee: course.monthlyFee },
      });
      return res.status(201).json({ course });
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/:id',
  requireRole('admin'),
  requirePermission('batches'),
  validate(updateCourseSchema),
  async (req, res, next) => {
    try {
      const course = await Course.findById(req.params.id);
      if (!course) {
        return next(new AppError('Course not found', 404, 'NOT_FOUND'));
      }
      const before = course.toObject();
      Object.assign(course, req.body);
      await course.save();
      await req.audit({
        action: 'COURSE_UPDATED',
        entityType: 'Course',
        entityId: course._id,
        before,
        after: course.toObject(),
      });
      return res.status(200).json({ course });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
