const express = require('express');
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const requirePermission = require('../middleware/requirePermission');
const validate = require('../middleware/validate');
const AppError = require('../utils/appError');
const { getKarachiDateString, getMonToSunWeek } = require('../utils/dates');
const { scanAttendanceCode, getSettingsDoc } = require('../services/attendance');
const { Attendance, Student, Teacher } = require('../models');
const {
  scanAttendanceSchema,
  listAttendanceQuerySchema,
  weekAttendanceQuerySchema,
  correctAttendanceSchema,
  manualAttendanceSchema,
} = require('../validators/attendance');

const router = express.Router();

router.use(auth);

router.post(
  '/scan',
  requireRole('admin'),
  requirePermission('attendance'),
  validate(scanAttendanceSchema),
  async (req, res, next) => {
    try {
      const result = await scanAttendanceCode({ code: req.body.code });
      const todayCount = await Attendance.countDocuments({ date: result.date });

      if (!result.alreadyMarked) {
        await req.audit({
          action: 'ATTENDANCE_SCANNED',
          entityType: 'Attendance',
          entityId: result.record._id,
          after: {
            personType: result.person.personType,
            code: result.person.code,
            status: result.status,
            date: result.date,
          },
        });
      }

      return res.status(result.alreadyMarked ? 200 : 201).json({
        ...result,
        todayCount,
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/',
  requireRole('admin', 'teacher'),
  requirePermission('attendance'),
  validate(listAttendanceQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const dateStr = req.query.date || getKarachiDateString();
      const type = req.query.type;

      const records = await Attendance.find({ date: dateStr, personType: type })
        .sort({ checkInAt: -1, createdAt: -1 })
        .lean();

      const personIds = records.map((r) => r.personId);
      let personMap = new Map();
      if (personIds.length > 0) {
        const people =
          type === 'student'
            ? await Student.find({ _id: mongoose.trusted({ $in: personIds }) })
                .select('rollNo fullName phone status')
                .lean()
            : await Teacher.find({ _id: mongoose.trusted({ $in: personIds }) })
                .select('employeeId fullName phone status')
                .lean();
        personMap = new Map(people.map((p) => [p._id.toString(), p]));
      }

      const items = records.map((r) => {
        const person = personMap.get(r.personId.toString()) || null;
        return {
          ...r,
          person: person
            ? {
                _id: person._id,
                fullName: person.fullName,
                code: type === 'student' ? person.rollNo : person.employeeId,
                phone: person.phone,
              }
            : null,
        };
      });

      const todayTotal = await Attendance.countDocuments({ date: dateStr });
      return res.status(200).json({ date: dateStr, type, items, todayTotal });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/week',
  requireRole('admin', 'teacher'),
  requirePermission('attendance'),
  validate(weekAttendanceQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const dateStr = req.query.date || getKarachiDateString();
      const type = req.query.type;
      const settings = await getSettingsDoc();
      const offDays = settings.offDays || ['Sun'];
      const weekDays = getMonToSunWeek(dateStr);
      const dateList = weekDays.map((d) => d.date);

      const records = await Attendance.find({
        personType: type,
        date: mongoose.trusted({ $in: dateList }),
      }).lean();

      const days = weekDays.map((day) => {
        const dayRecords = records.filter((r) => r.date === day.date);
        const presentOnly = dayRecords.filter((r) => r.status === 'present').length;
        const late = dayRecords.filter((r) => r.status === 'late').length;
        const absent = dayRecords.filter((r) => r.status === 'absent').length;
        const leave = dayRecords.filter((r) => r.status === 'leave').length;
        const present = presentOnly + late;
        const total = present + absent;
        const isOffDay = offDays.includes(day.dayLabel) && dayRecords.length === 0;
        const percentage = total > 0 ? Math.round((present / total) * 100) : 0;

        return {
          date: day.date,
          dayLabel: day.dayLabel,
          isOffDay,
          present,
          late,
          absent,
          leave,
          percentage,
        };
      });

      const totals = days.reduce(
        (acc, d) => ({
          present: acc.present + d.present,
          late: acc.late + d.late,
          absent: acc.absent + d.absent,
          leave: acc.leave + d.leave,
        }),
        { present: 0, late: 0, absent: 0, leave: 0 }
      );

      return res.status(200).json({ type, days, totals });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/manual',
  requireRole('admin'),
  requirePermission('attendance'),
  validate(manualAttendanceSchema),
  async (req, res, next) => {
    try {
      const { personType, personId, date, status, correctionReason } = req.body;
      const existing = await Attendance.findOne({ personType, personId, date });
      if (existing) {
        const before = { status: existing.status, correctionReason: existing.correctionReason };
        existing.status = status;
        existing.source = 'manual';
        existing.correctedBy = req.user._id;
        existing.correctionReason = correctionReason;
        await existing.save();

        await req.audit({
          action: 'ATTENDANCE_CORRECTED',
          entityType: 'Attendance',
          entityId: existing._id,
          before,
          after: { status, correctionReason },
        });
        return res.status(200).json({ record: existing });
      }

      const record = await Attendance.create({
        personType,
        personId,
        date,
        checkInAt: status === 'present' || status === 'late' ? new Date() : null,
        status,
        source: 'manual',
        correctedBy: req.user._id,
        correctionReason,
      });

      await req.audit({
        action: 'ATTENDANCE_MANUAL_CREATED',
        entityType: 'Attendance',
        entityId: record._id,
        after: { personType, personId, date, status, correctionReason },
      });

      return res.status(201).json({ record });
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/:id',
  requireRole('admin'),
  requirePermission('attendance'),
  validate(correctAttendanceSchema),
  async (req, res, next) => {
    try {
      const record = await Attendance.findById(req.params.id);
      if (!record) {
        return next(new AppError('Attendance record not found', 404, 'NOT_FOUND'));
      }

      const before = {
        status: record.status,
        correctionReason: record.correctionReason,
      };

      record.status = req.body.status;
      record.correctionReason = req.body.correctionReason;
      record.correctedBy = req.user._id;
      record.source = 'manual';
      await record.save();

      await req.audit({
        action: 'ATTENDANCE_CORRECTED',
        entityType: 'Attendance',
        entityId: record._id,
        before,
        after: {
          status: record.status,
          correctionReason: record.correctionReason,
        },
      });

      return res.status(200).json({ record });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
