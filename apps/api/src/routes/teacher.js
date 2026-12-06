const express = require('express');
const mongoose = require('mongoose');
const { z } = require('zod');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const validate = require('../middleware/validate');
const AppError = require('../utils/appError');
const { getKarachiDateString } = require('../utils/dates');
const { Teacher, Batch, Enrollment, Attendance, Mark, User } = require('../models');

const router = express.Router();

const createMarksSchema = z
  .object({
    title: z.string().trim().min(1, 'Test title is required'),
    totalMarks: z.number().int().min(1, 'Total marks must be at least 1').default(100),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD'),
    entries: z
      .array(
        z
          .object({
            studentId: z.string().trim().min(1),
            obtainedMarks: z.number().min(0, 'Marks cannot be negative'),
          })
          .strict()
      )
      .min(1, 'At least one mark entry is required'),
  })
  .strict();

const updateMarkSchema = z
  .object({
    obtainedMarks: z.number().min(0, 'Marks cannot be negative'),
  })
  .strict();

const updateProfileSchema = z
  .object({
    phone: z.string().trim().min(7).max(20).optional(),
    address: z.string().trim().max(300).optional(),
  })
  .strict();

router.use(auth, requireRole('teacher'));

async function getTeacherDoc(userId) {
  return Teacher.findOne({ userId });
}

async function getOwnedBatch(batchId, teacherId) {
  return Batch.findOne({ _id: batchId, teacherId }).populate('courseId', 'name').lean();
}

router.get('/batches', async (req, res, next) => {
  try {
    const teacher = await getTeacherDoc(req.user._id);
    if (!teacher) return next(new AppError('Teacher profile not found', 404, 'NOT_FOUND'));

    const batches = await Batch.find({ teacherId: teacher._id, status: 'active' })
      .populate('courseId', 'name')
      .sort({ name: 1 })
      .lean();

    const batchIds = batches.map((b) => b._id);
    const counts = batchIds.length
      ? await Enrollment.aggregate([
          { $match: { status: 'active', batchId: { $in: batchIds } } },
          { $group: { _id: '$batchId', count: { $sum: 1 } } },
        ])
      : [];
    const countMap = new Map(counts.map((c) => [c._id.toString(), c.count]));

    const items = batches.map((b) => ({
      _id: b._id,
      name: b.name,
      courseName: b.courseId?.name || '',
      days: b.days || [],
      startTime: b.startTime,
      endTime: b.endTime,
      room: b.room,
      capacity: b.capacity,
      studentCount: countMap.get(b._id.toString()) || 0,
    }));

    return res.status(200).json({ items });
  } catch (err) {
    return next(err);
  }
});

router.get('/batches/:id/students', async (req, res, next) => {
  try {
    const teacher = await getTeacherDoc(req.user._id);
    if (!teacher) return next(new AppError('Teacher profile not found', 404, 'NOT_FOUND'));

    const batch = await getOwnedBatch(req.params.id, teacher._id);
    if (!batch) {
      return next(new AppError('Batch not found', 404, 'BATCH_NOT_FOUND'));
    }

    const enrollments = await Enrollment.find({ batchId: batch._id, status: 'active' })
      .populate('studentId', 'rollNo fullName parentName phone status')
      .lean();

    const monthPrefix = new RegExp(`^${getKarachiDateString().slice(0, 7)}-`);
    const studentIds = enrollments.map((e) => e.studentId?._id).filter(Boolean);
    const monthAttendance = studentIds.length
      ? await Attendance.find({
          personType: 'student',
          personId: mongoose.trusted({ $in: studentIds }),
          date: monthPrefix,
        })
          .select('personId status')
          .lean()
      : [];

    const items = enrollments
      .filter((e) => e.studentId)
      .map((e) => {
        const s = e.studentId;
        const recs = monthAttendance.filter((a) => a.personId.toString() === s._id.toString());
        const present = recs.filter((r) => r.status === 'present' || r.status === 'late').length;
        const absent = recs.filter((r) => r.status === 'absent').length;

        return {
          _id: s._id,
          rollNo: s.rollNo,
          fullName: s.fullName,
          parentName: s.parentName,
          phone: s.phone,
          status: s.status,
          monthAttendance: { present, absent },
        };
      });

    return res.status(200).json({ batch: { _id: batch._id, name: batch.name }, items });
  } catch (err) {
    return next(err);
  }
});

router.get('/batches/:id/marks', async (req, res, next) => {
  try {
    const teacher = await getTeacherDoc(req.user._id);
    if (!teacher) return next(new AppError('Teacher profile not found', 404, 'NOT_FOUND'));

    const batch = await getOwnedBatch(req.params.id, teacher._id);
    if (!batch) {
      return next(new AppError('Batch not found', 404, 'BATCH_NOT_FOUND'));
    }

    const items = await Mark.find({ batchId: batch._id })
      .populate('studentId', 'rollNo fullName')
      .sort({ date: -1, createdAt: -1 })
      .lean();

    return res.status(200).json({ items });
  } catch (err) {
    return next(err);
  }
});

router.post('/batches/:id/marks', validate(createMarksSchema), async (req, res, next) => {
  try {
    const teacher = await getTeacherDoc(req.user._id);
    if (!teacher) return next(new AppError('Teacher profile not found', 404, 'NOT_FOUND'));

    const batch = await getOwnedBatch(req.params.id, teacher._id);
    if (!batch) {
      return next(new AppError('Batch not found', 404, 'BATCH_NOT_FOUND'));
    }

    const { title, totalMarks, date, entries } = req.body;
    for (const entry of entries) {
      if (entry.obtainedMarks > totalMarks) {
        return next(
          new AppError(
            `Obtained marks (${entry.obtainedMarks}) cannot exceed total marks (${totalMarks})`,
            400,
            'INVALID_MARKS'
          )
        );
      }
    }

    const activeEnrollments = await Enrollment.find({ batchId: batch._id, status: 'active' })
      .select('studentId')
      .lean();
    const enrolledIds = new Set(activeEnrollments.map((e) => e.studentId.toString()));

    for (const entry of entries) {
      if (!enrolledIds.has(entry.studentId)) {
        return next(
          new AppError('Student is not actively enrolled in this batch', 400, 'STUDENT_NOT_IN_BATCH')
        );
      }
    }

    const docs = await Mark.insertMany(
      entries.map((entry) => ({
        studentId: entry.studentId,
        batchId: batch._id,
        title,
        totalMarks,
        obtainedMarks: entry.obtainedMarks,
        date,
        enteredBy: req.user._id,
      }))
    );

    return res.status(201).json({ items: docs });
  } catch (err) {
    return next(err);
  }
});

router.patch('/marks/:id', validate(updateMarkSchema), async (req, res, next) => {
  try {
    const teacher = await getTeacherDoc(req.user._id);
    if (!teacher) return next(new AppError('Teacher profile not found', 404, 'NOT_FOUND'));

    const mark = await Mark.findById(req.params.id);
    if (!mark) {
      return next(new AppError('Mark entry not found', 404, 'NOT_FOUND'));
    }

    const ownedBatch = await getOwnedBatch(mark.batchId, teacher._id);
    if (!ownedBatch) {
      return next(new AppError('Mark entry not found', 404, 'NOT_FOUND'));
    }

    if (mark.enteredBy.toString() !== req.user._id.toString()) {
      return next(new AppError('You can only edit marks you entered', 403, 'FORBIDDEN'));
    }

    if (req.body.obtainedMarks > mark.totalMarks) {
      return next(
        new AppError(
          `Obtained marks (${req.body.obtainedMarks}) cannot exceed total marks (${mark.totalMarks})`,
          400,
          'INVALID_MARKS'
        )
      );
    }

    mark.obtainedMarks = req.body.obtainedMarks;
    mark.updatedBy = req.user._id;
    await mark.save();

    return res.status(200).json({ mark });
  } catch (err) {
    return next(err);
  }
});

router.patch('/profile', validate(updateProfileSchema), async (req, res, next) => {
  try {
    const teacher = await getTeacherDoc(req.user._id);
    if (!teacher) return next(new AppError('Teacher profile not found', 404, 'NOT_FOUND'));

    if (req.body.phone !== undefined) {
      teacher.phone = req.body.phone;
      await User.updateOne({ _id: req.user._id }, { $set: { phone: req.body.phone } });
    }
    if (req.body.address !== undefined) {
      teacher.address = req.body.address;
    }
    await teacher.save();

    return res.status(200).json({
      profile: {
        id: teacher._id,
        employeeId: teacher.employeeId,
        fullName: teacher.fullName,
        phone: teacher.phone,
        address: teacher.address,
      },
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
