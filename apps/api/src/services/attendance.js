const mongoose = require('mongoose');
const AppError = require('../utils/appError');
const {
  getKarachiDateString,
  getKarachiTimeString,
  getKarachiWeekday,
  parseTimeToMinutes,
} = require('../utils/dates');
const { Student, Teacher, Batch, Enrollment, Attendance, Setting } = require('../models');

async function getSettingsDoc() {
  return Setting.findOneAndUpdate(
    { key: 'default' },
    { $setOnInsert: { key: 'default' } },
    { upsert: true, new: true }
  );
}

async function findPersonByCode(rawCode) {
  const code = String(rawCode || '').trim();
  if (!code) return null;

  const student = await Student.findOne({ rollNo: code })
    .collation({ locale: 'en', strength: 2 })
    .lean();
  if (student) {
    return {
      personType: 'student',
      code: student.rollNo,
      person: student,
    };
  }

  const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const teacher = await Teacher.findOne({
    employeeId: new RegExp(`^${escaped}$`, 'i'),
  }).lean();
  if (teacher) {
    return {
      personType: 'teacher',
      code: teacher.employeeId,
      person: teacher,
    };
  }

  return null;
}

async function scanAttendanceCode({ code, now = new Date() }) {
  const match = await findPersonByCode(code);
  if (!match) {
    throw new AppError('ID not found', 404, 'ID_NOT_FOUND');
  }

  const { personType, code: canonicalCode, person } = match;
  if (person.status !== 'active') {
    throw new AppError(
      `${personType === 'student' ? 'Student' : 'Teacher'} is ${person.status} and cannot be marked`,
      400,
      'PERSON_INACTIVE'
    );
  }

  const dateStr = getKarachiDateString(now);
  const existing = await Attendance.findOne({
    personType,
    personId: person._id,
    date: dateStr,
  }).lean();

  if (existing) {
    const markedTime = getKarachiTimeString(existing.checkInAt || existing.createdAt);
    return {
      alreadyMarked: true,
      message: `Already marked at ${markedTime}`,
      status: existing.status,
      time: markedTime,
      date: dateStr,
      person: {
        id: person._id,
        personType,
        fullName: person.fullName,
        code: canonicalCode,
      },
      record: existing,
    };
  }

  const settings = await getSettingsDoc();
  const currentTimeStr = getKarachiTimeString(now);
  const currentMinutes = parseTimeToMinutes(currentTimeStr);
  const cutoffMinutes =
    parseTimeToMinutes(settings.officialCheckIn) + (settings.graceMinutes || 0);

  const status = currentMinutes <= cutoffMinutes ? 'present' : 'late';

  const record = await Attendance.create({
    personType,
    personId: person._id,
    date: dateStr,
    checkInAt: now,
    status,
    source: 'scanner',
  });

  return {
    alreadyMarked: false,
    message: status === 'present' ? 'Marked Present' : 'Marked Late',
    status,
    time: currentTimeStr,
    date: dateStr,
    person: {
      id: person._id,
      personType,
      fullName: person.fullName,
      code: canonicalCode,
    },
    record,
  };
}

async function runMarkAbsentJob(targetDate = new Date()) {
  const settings = await getSettingsDoc();
  const dateStr = getKarachiDateString(targetDate);
  const weekday = getKarachiWeekday(targetDate);

  if ((settings.offDays || []).includes(weekday)) {
    return { skipped: true, reason: 'OFF_DAY', date: dateStr, weekday, markedCount: 0 };
  }

  let markedCount = 0;

  // Active teachers
  const activeTeachers = await Teacher.find({ status: 'active' }).select('_id').lean();
  for (const t of activeTeachers) {
    const res = await Attendance.updateOne(
      { personType: 'teacher', personId: t._id, date: dateStr },
      {
        $setOnInsert: {
          personType: 'teacher',
          personId: t._id,
          date: dateStr,
          status: 'absent',
          source: 'manual',
        },
      },
      { upsert: true }
    );
    if (res.upsertedCount > 0) markedCount += 1;
  }

  // Active students enrolled in active batches scheduled on this weekday
  const todayBatches = await Batch.find({ status: 'active', days: weekday })
    .select('_id')
    .lean();

  if (todayBatches.length > 0) {
    const batchIds = todayBatches.map((b) => b._id);
    const enrollments = await Enrollment.find({
      status: 'active',
      batchId: mongoose.trusted({ $in: batchIds }),
    })
      .select('studentId')
      .lean();

    const uniqueStudentIds = [...new Set(enrollments.map((e) => e.studentId.toString()))];
    if (uniqueStudentIds.length > 0) {
      const activeStudents = await Student.find({
        status: 'active',
        _id: mongoose.trusted({ $in: uniqueStudentIds }),
      })
        .select('_id')
        .lean();

      for (const s of activeStudents) {
        const res = await Attendance.updateOne(
          { personType: 'student', personId: s._id, date: dateStr },
          {
            $setOnInsert: {
              personType: 'student',
              personId: s._id,
              date: dateStr,
              status: 'absent',
              source: 'manual',
            },
          },
          { upsert: true }
        );
        if (res.upsertedCount > 0) markedCount += 1;
      }
    }
  }

  return { skipped: false, date: dateStr, weekday, markedCount };
}

module.exports = {
  getSettingsDoc,
  scanAttendanceCode,
  runMarkAbsentJob,
};
