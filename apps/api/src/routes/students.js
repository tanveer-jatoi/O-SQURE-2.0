const express = require('express');
const crypto = require('crypto');
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const requirePermission = require('../middleware/requirePermission');
const validate = require('../middleware/validate');
const AppError = require('../utils/appError');
const { hashPassword } = require('../utils/hash');
const { Student, Enrollment, Batch, Setting, Counter, User, RefreshToken, FeeVoucher } = require('../models');
const { getNextSequence, formatRollNo } = require('../services/counters');
const { generateFirstVoucherForStudent } = require('../services/vouchers');
const {
  createStudentSchema,
  updateStudentSchema,
  listStudentsQuerySchema,
} = require('../validators/students');

const router = express.Router();

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function getSettingsDoc() {
  return Setting.findOneAndUpdate(
    { key: 'default' },
    { $setOnInsert: { key: 'default' } },
    { upsert: true, new: true }
  );
}

router.use(auth, requireRole('admin'), requirePermission('students'));

router.get('/next-roll-no', async (_req, res, next) => {
  try {
    const settings = await getSettingsDoc();
    const counter = await Counter.findOne({ key: 'rollNo' }).lean();
    let candidateSeq = Math.max((counter?.value || 0) + 1, settings.nextRollNo || 1);
    let candidateRollNo = formatRollNo(settings.rollNoPrefix, candidateSeq);

    // Skip any existing rollNo (e.g. from imported students)
    while (
      await Student.findOne({ rollNo: candidateRollNo })
        .collation({ locale: 'en', strength: 2 })
        .select('_id')
        .lean()
    ) {
      candidateSeq += 1;
      candidateRollNo = formatRollNo(settings.rollNoPrefix, candidateSeq);
    }

    return res.status(200).json({
      rollNo: candidateRollNo,
      sequence: candidateSeq,
      prefix: settings.rollNoPrefix,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/', validate(listStudentsQuerySchema, 'query'), async (req, res, next) => {
  try {
    const { page, limit, q, status, batchId } = req.query;
    const filter = {};
    if (status) filter.status = status;

    if (batchId) {
      const enrollments = await Enrollment.find({ batchId, status: 'active' })
        .select('studentId')
        .lean();
      filter._id = mongoose.trusted({ $in: enrollments.map((e) => e.studentId) });
    }

    const buildQuery = (baseQuery) => {
      if (!q) return baseQuery;
      const regex = new RegExp(escapeRegex(q), 'i');
      return baseQuery.or([{ rollNo: regex }, { fullName: regex }, { phone: regex }]);
    };

    const skip = (page - 1) * limit;
    const [students, total] = await Promise.all([
      buildQuery(Student.find(filter)).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      buildQuery(Student.countDocuments(filter)),
    ]);

    const studentIds = students.map((s) => s._id);
    const activeEnrollments = studentIds.length
      ? await Enrollment.find({
          status: 'active',
          studentId: mongoose.trusted({ $in: studentIds }),
        })
          .populate('batchId', 'name')
          .lean()
      : [];

    const batchesByStudent = new Map();
    for (const enr of activeEnrollments) {
      const key = enr.studentId.toString();
      if (!batchesByStudent.has(key)) batchesByStudent.set(key, []);
      if (enr.batchId) batchesByStudent.get(key).push(enr.batchId);
    }

    const items = students.map((s) => ({
      ...s,
      batches: batchesByStudent.get(s._id.toString()) || [],
    }));

    return res.status(200).json({
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/', validate(createStudentSchema), async (req, res, next) => {
  try {
    const settings = await getSettingsDoc();
    let rollNo = req.body.rollNo ? req.body.rollNo.trim() : '';

    if (rollNo) {
      const existing = await Student.findOne({ rollNo })
        .collation({ locale: 'en', strength: 2 })
        .select('_id')
        .lean();
      if (existing) {
        return next(new AppError(`Roll number ${rollNo} already exists`, 409, 'DUPLICATE_ROLL_NO'));
      }
    } else {
      let seq = await getNextSequence('rollNo', { minValue: settings.nextRollNo || 1 });
      rollNo = formatRollNo(settings.rollNoPrefix, seq);
      while (
        await Student.findOne({ rollNo })
          .collation({ locale: 'en', strength: 2 })
          .select('_id')
          .lean()
      ) {
        seq = await getNextSequence('rollNo');
        rollNo = formatRollNo(settings.rollNoPrefix, seq);
      }
    }

    let batch = null;
    if (req.body.batchId) {
      batch = await Batch.findById(req.body.batchId).populate('courseId');
      if (!batch) {
        return next(new AppError('Selected batch not found', 404, 'BATCH_NOT_FOUND'));
      }
    }

    const student = await Student.create({
      rollNo,
      fullName: req.body.fullName,
      parentName: req.body.parentName,
      parentPhone: req.body.parentPhone || '',
      phone: req.body.phone,
      email: req.body.email || undefined,
      dob: req.body.dob ? new Date(req.body.dob) : null,
      gender: req.body.gender,
      address: req.body.address || '',
      status: req.body.status,
      discount: req.body.discount || { type: 'none', value: 0, reason: '' },
      registrationFee: req.body.registrationFee ?? 0,
      openingBalance: req.body.openingBalance ?? 0,
      feeStartMonth: req.body.feeStartMonth || '',
      importedFromOld: false,
    });

    let enrollment = null;
    if (batch) {
      const monthlyFee =
        req.body.monthlyFee !== undefined ? req.body.monthlyFee : (batch.courseId?.monthlyFee ?? 0);
      enrollment = await Enrollment.create({
        studentId: student._id,
        batchId: batch._id,
        feeAmount: monthlyFee,
        discount: 0,
        status: 'active',
      });
    }

    await generateFirstVoucherForStudent({ student, enrollment, batch });

    await req.audit({
      action: 'STUDENT_CREATED',
      entityType: 'Student',
      entityId: student._id,
      after: { rollNo: student.rollNo, fullName: student.fullName },
    });

    return res.status(201).json({ student });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const student = await Student.findById(req.params.id).lean();
    if (!student) {
      return next(new AppError('Student not found', 404, 'NOT_FOUND'));
    }

    const enrollments = await Enrollment.find({ studentId: student._id })
      .populate({ path: 'batchId', populate: { path: 'courseId', select: 'name monthlyFee' } })
      .sort({ createdAt: -1 })
      .lean();

    let appLogin = { exists: false, status: null, mustChangePassword: false, loginId: student.rollNo };
    if (student.userId) {
      const appUser = await User.findById(student.userId)
        .select('status mustChangePassword loginId')
        .lean();
      if (appUser) {
        appLogin = {
          exists: true,
          status: appUser.status,
          mustChangePassword: Boolean(appUser.mustChangePassword),
          loginId: appUser.loginId || student.rollNo,
        };
      }
    }

    const vouchers = await FeeVoucher.find({ studentId: student._id })
      .sort({ month: -1, createdAt: -1 })
      .lean();

    return res.status(200).json({ student, enrollments, vouchers, appLogin });
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id', validate(updateStudentSchema), async (req, res, next) => {
  try {
    const student = await Student.findById(req.params.id);
    if (!student) {
      return next(new AppError('Student not found', 404, 'NOT_FOUND'));
    }

    const before = student.toObject();

    if (req.body.rollNo && req.body.rollNo.toLowerCase() !== student.rollNo.toLowerCase()) {
      const clash = await Student.findOne({ rollNo: req.body.rollNo })
        .collation({ locale: 'en', strength: 2 })
        .select('_id')
        .lean();
      if (clash) {
        return next(
          new AppError(`Roll number ${req.body.rollNo} already exists`, 409, 'DUPLICATE_ROLL_NO')
        );
      }
      student.rollNo = req.body.rollNo;
    }

    const fields = ['fullName', 'parentName', 'phone', 'gender', 'address', 'status', 'discount'];
    for (const field of fields) {
      if (req.body[field] !== undefined) {
        student[field] = req.body[field];
      }
    }
    if (req.body.email !== undefined) {
      student.email = req.body.email || undefined;
    }
    if (req.body.dob !== undefined) {
      student.dob = req.body.dob ? new Date(req.body.dob) : null;
    }

    await student.save();

    await req.audit({
      action: 'STUDENT_UPDATED',
      entityType: 'Student',
      entityId: student._id,
      before,
      after: student.toObject(),
    });

    return res.status(200).json({ student });
  } catch (err) {
    return next(err);
  }
});

function generateTempPassword() {
  return crypto.randomBytes(9).toString('base64url').slice(0, 10);
}

router.post('/:id/app-login', async (req, res, next) => {
  try {
    const student = await Student.findById(req.params.id);
    if (!student) {
      return next(new AppError('Student not found', 404, 'NOT_FOUND'));
    }

    const tempPassword = generateTempPassword();
    const passwordHash = await hashPassword(tempPassword);

    let appUser = student.userId ? await User.findById(student.userId) : null;
    if (appUser && appUser.status === 'active') {
      return next(new AppError('App login already exists for this student', 409, 'APP_LOGIN_EXISTS'));
    }

    if (appUser) {
      appUser.loginId = student.rollNo;
      appUser.passwordHash = passwordHash;
      appUser.status = 'active';
      appUser.mustChangePassword = true;
      appUser.failedLoginCount = 0;
      appUser.lockUntil = null;
      await appUser.save();
    } else {
      appUser = await User.create({
        fullName: student.fullName,
        loginId: student.rollNo,
        email: student.email || undefined,
        passwordHash,
        role: 'student',
        permissions: [],
        status: 'active',
        mustChangePassword: true,
      });
      student.userId = appUser._id;
      await student.save();
    }

    await req.audit({
      action: 'STUDENT_APP_LOGIN_CREATED',
      entityType: 'Student',
      entityId: student._id,
      after: { rollNo: student.rollNo, userId: appUser._id.toString() },
    });

    return res.status(201).json({
      loginId: student.rollNo,
      temporaryPassword: tempPassword,
      mustChangePassword: true,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/app-login/reset', async (req, res, next) => {
  try {
    const student = await Student.findById(req.params.id);
    if (!student || !student.userId) {
      return next(new AppError('App login not found for this student', 404, 'NOT_FOUND'));
    }

    const appUser = await User.findById(student.userId).select('+passwordHash');
    if (!appUser) {
      return next(new AppError('App login not found', 404, 'NOT_FOUND'));
    }

    const tempPassword = generateTempPassword();
    appUser.passwordHash = await hashPassword(tempPassword);
    appUser.mustChangePassword = true;
    appUser.status = 'active';
    appUser.failedLoginCount = 0;
    appUser.lockUntil = null;
    await appUser.save();

    await RefreshToken.updateMany(
      { userId: appUser._id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    await req.audit({
      action: 'STUDENT_APP_PASSWORD_RESET',
      entityType: 'Student',
      entityId: student._id,
      after: { rollNo: student.rollNo },
    });

    return res.status(200).json({
      loginId: student.rollNo,
      temporaryPassword: tempPassword,
      mustChangePassword: true,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/app-login/disable', async (req, res, next) => {
  try {
    const student = await Student.findById(req.params.id);
    if (!student || !student.userId) {
      return next(new AppError('App login not found for this student', 404, 'NOT_FOUND'));
    }

    const appUser = await User.findById(student.userId);
    if (!appUser) {
      return next(new AppError('App login not found', 404, 'NOT_FOUND'));
    }

    appUser.status = 'disabled';
    await appUser.save();

    await RefreshToken.updateMany(
      { userId: appUser._id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    await req.audit({
      action: 'STUDENT_APP_LOGIN_DISABLED',
      entityType: 'Student',
      entityId: student._id,
      after: { rollNo: student.rollNo, status: 'disabled' },
    });

    return res.status(200).json({ status: 'disabled' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
