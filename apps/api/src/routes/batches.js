const express = require('express');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const requirePermission = require('../middleware/requirePermission');
const validate = require('../middleware/validate');
const AppError = require('../utils/appError');
const { Batch, Course, Student, Enrollment } = require('../models');
const {
  createBatchSchema,
  updateBatchSchema,
  enrollStudentSchema,
} = require('../validators/academics');

const router = express.Router();

router.use(auth);

router.get('/', requireRole('admin', 'teacher'), requirePermission('batches'), async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.courseId) filter.courseId = req.query.courseId;

    const batches = await Batch.find(filter)
      .populate('courseId', 'name monthlyFee')
      .populate('teacherId', 'employeeId fullName')
      .sort({ createdAt: -1 })
      .lean();

    const activeCounts = await Enrollment.aggregate([
      { $match: { status: 'active' } },
      { $group: { _id: '$batchId', count: { $sum: 1 } } },
    ]);
    const countMap = new Map(activeCounts.map((c) => [c._id.toString(), c.count]));

    const items = batches.map((b) => ({
      ...b,
      enrolledCount: countMap.get(b._id.toString()) || 0,
    }));

    return res.status(200).json({ items });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/',
  requireRole('admin'),
  requirePermission('batches'),
  validate(createBatchSchema),
  async (req, res, next) => {
    try {
      const course = await Course.findById(req.body.courseId).lean();
      if (!course) {
        return next(new AppError('Course not found', 404, 'COURSE_NOT_FOUND'));
      }

      const batch = await Batch.create({
        ...req.body,
        teacherId: req.body.teacherId || null,
        startDate: req.body.startDate ? new Date(req.body.startDate) : new Date(),
      });

      await req.audit({
        action: 'BATCH_CREATED',
        entityType: 'Batch',
        entityId: batch._id,
        after: { name: batch.name, courseId: batch.courseId },
      });

      return res.status(201).json({ batch });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/:id',
  requireRole('admin', 'teacher'),
  requirePermission('batches'),
  async (req, res, next) => {
    try {
      const batch = await Batch.findById(req.params.id)
        .populate('courseId', 'name monthlyFee')
        .populate('teacherId', 'employeeId fullName')
        .lean();
      if (!batch) {
        return next(new AppError('Batch not found', 404, 'NOT_FOUND'));
      }

      const enrollments = await Enrollment.find({ batchId: batch._id, status: 'active' })
        .populate('studentId', 'rollNo fullName phone status')
        .lean();

      return res.status(200).json({ batch, enrollments });
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/:id',
  requireRole('admin'),
  requirePermission('batches'),
  validate(updateBatchSchema),
  async (req, res, next) => {
    try {
      const batch = await Batch.findById(req.params.id);
      if (!batch) {
        return next(new AppError('Batch not found', 404, 'NOT_FOUND'));
      }

      const before = batch.toObject();
      Object.assign(batch, req.body);
      await batch.save();

      await req.audit({
        action: 'BATCH_UPDATED',
        entityType: 'Batch',
        entityId: batch._id,
        before,
        after: batch.toObject(),
      });

      return res.status(200).json({ batch });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/:id/enroll',
  requireRole('admin'),
  requirePermission('batches'),
  validate(enrollStudentSchema),
  async (req, res, next) => {
    try {
      const batch = await Batch.findById(req.params.id).populate('courseId');
      if (!batch || batch.status !== 'active') {
        return next(new AppError('Active batch not found', 404, 'BATCH_NOT_FOUND'));
      }

      const student = await Student.findById(req.body.studentId);
      if (!student) {
        return next(new AppError('Student not found', 404, 'STUDENT_NOT_FOUND'));
      }

      const activeCount = await Enrollment.countDocuments({ batchId: batch._id, status: 'active' });
      if (activeCount >= batch.capacity) {
        return next(new AppError('Batch is at full capacity', 409, 'BATCH_FULL'));
      }

      const feeAmount =
        req.body.feeAmount !== undefined ? req.body.feeAmount : batch.courseId?.monthlyFee ?? 0;

      const enrollment = await Enrollment.create({
        studentId: student._id,
        batchId: batch._id,
        feeAmount,
        discount: req.body.discount || 0,
        status: 'active',
      });

      await req.audit({
        action: 'STUDENT_ENROLLED',
        entityType: 'Enrollment',
        entityId: enrollment._id,
        after: { studentId: student._id, batchId: batch._id, feeAmount },
      });

      return res.status(201).json({ enrollment });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
