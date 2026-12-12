const mongoose = require('mongoose');
const { getKarachiDateString, getKarachiWeekday } = require('../utils/dates');
const {
  Student,
  Teacher,
  Attendance,
  FeeVoucher,
  Payment,
  Setting,
} = require('../models');

const CACHE_TTL_MS = 60 * 1000;
let cachedSummary = null;
let cachedAt = 0;

function clearDashboardCache() {
  cachedSummary = null;
  cachedAt = 0;
}

function getLastNDaysKarachi(n = 7, now = new Date()) {
  const todayStr = getKarachiDateString(now);
  const [y, m, d] = todayStr.split('-').map(Number);
  const days = [];

  for (let offset = n - 1; offset >= 0; offset -= 1) {
    const dt = new Date(Date.UTC(y, m - 1, d - offset));
    const yyyy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    const dateStr = `${yyyy}-${mm}-${dd}`;
    const weekday = getKarachiWeekday(new Date(Date.UTC(y, m - 1, d - offset, 12, 0, 0)));
    days.push({
      date: dateStr,
      dayLabel: offset === 0 ? 'Today' : weekday,
      weekday,
    });
  }
  return days;
}

function karachiDayBoundsUtc(dateStr) {
  // Asia/Karachi is UTC+05:00 (no DST)
  const [y, m, d] = dateStr.split('-').map(Number);
  const start = new Date(Date.UTC(y, m - 1, d, -5, 0, 0, 0));
  const end = new Date(Date.UTC(y, m - 1, d, 18, 59, 59, 999));
  return { start, end };
}

function buildWeekStrip(days, records, offDays) {
  const mappedDays = days.map((day) => {
    const dayRecords = records.filter((r) => r.date === day.date);
    const presentOnly = dayRecords.filter((r) => r.status === 'present').length;
    const late = dayRecords.filter((r) => r.status === 'late').length;
    const absent = dayRecords.filter((r) => r.status === 'absent').length;
    const leave = dayRecords.filter((r) => r.status === 'leave').length;
    const present = presentOnly + late;
    const total = present + absent;
    const isOffDay = offDays.includes(day.weekday) && dayRecords.length === 0;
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

  const totals = mappedDays.reduce(
    (acc, item) => ({
      present: acc.present + item.present,
      absent: acc.absent + item.absent,
      late: acc.late + item.late,
      leave: acc.leave + item.leave,
    }),
    { present: 0, absent: 0, late: 0, leave: 0 }
  );

  return { days: mappedDays, totals };
}

function formatActivityItem(log) {
  const actor = log.actorId?.fullName || 'System';
  const actionMap = {
    LOGIN_SUCCESS: { icon: 'login', text: `${actor} signed in` },
    STUDENT_CREATED: { icon: 'person_add', text: `${actor} added a new student` },
    TEACHER_CREATED: { icon: 'person_book', text: `${actor} added a new teacher` },
    ATTENDANCE_SCANNED: {
      icon: 'how_to_reg',
      text: `${log.after?.code || 'Member'} checked in (${log.after?.status || 'present'})`,
    },
    ATTENDANCE_CORRECTED: { icon: 'edit_calendar', text: `${actor} corrected attendance` },
    PAYMENT_RECORDED: { icon: 'payments', text: `${actor} recorded a fee payment` },
    PAYMENT_APPROVED: { icon: 'check_circle', text: `${actor} approved a payment` },
    PAYMENT_REJECTED: { icon: 'cancel', text: `${actor} rejected a payment` },
    VOUCHERS_GENERATED: { icon: 'receipt_long', text: `${actor} generated monthly vouchers` },
    SALARY_PAID: { icon: 'account_balance_wallet', text: `${actor} paid teacher salary` },
  };

  const mapped = actionMap[log.action] || {
    icon: 'history',
    text: `${actor}: ${log.action.toLowerCase().replace(/_/g, ' ')}`,
  };

  const time = new Date(log.createdAt).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Karachi',
  });

  return {
    _id: log._id,
    icon: mapped.icon,
    text: mapped.text,
    time,
    createdAt: log.createdAt,
  };
}

async function getDashboardSummary({ bypassCache = false } = {}) {
  const now = new Date();
  if (!bypassCache && cachedSummary && Date.now() - cachedAt < CACHE_TTL_MS) {
    return cachedSummary;
  }

  const settings = await Setting.findOneAndUpdate(
    { key: 'default' },
    { $setOnInsert: { key: 'default' } },
    { upsert: true, new: true }
  ).lean();
  const offDays = settings.offDays || ['Sun'];

  const last7Days = getLastNDaysKarachi(7, now);
  const todayStr = last7Days[6].date;
  const yesterdayStr = last7Days[5].date;
  const todayBounds = karachiDayBoundsUtc(todayStr);
  const weekStartBounds = karachiDayBoundsUtc(last7Days[0].date);

  const [
    totalActiveStudents,
    todayStudentAttendance,
    pendingPaymentsDocs,
    pendingApprovalsCount,
    unpaidVouchers,
    partialVouchers,
    approvedPaymentsLast7,
    weekAttendanceRecords,
    recentScans,
    recentApprovedPayments,
  ] = await Promise.all([
    Student.countDocuments({ status: 'active' }),
    Attendance.find({ personType: 'student', date: todayStr }).select('status').lean(),
    Payment.find({ status: 'pending' })
      .populate('studentId', 'fullName rollNo')
      .populate('voucherId', 'voucherNo month')
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
    Payment.countDocuments({ status: 'pending' }),
    FeeVoucher.find({ status: 'unpaid' }).select('studentId total paidAmount dueDate').lean(),
    FeeVoucher.find({ status: 'partial' }).select('studentId total paidAmount dueDate').lean(),
    Payment.find({
      status: 'approved',
      createdAt: mongoose.trusted({ $gte: weekStartBounds.start, $lte: todayBounds.end }),
    })
      .select('amount createdAt')
      .lean(),
    Attendance.find({
      date: mongoose.trusted({ $in: last7Days.map((d) => d.date) }),
    })
      .select('personType date status')
      .lean(),
    Attendance.find({ checkInAt: mongoose.trusted({ $ne: null }) })
      .sort({ checkInAt: -1 })
      .limit(5)
      .select('personType status checkInAt')
      .lean(),
    Payment.find({ status: 'approved' })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate('studentId', 'fullName rollNo')
      .select('amount method createdAt studentId')
      .lean(),
  ]);

  // 1. Today's Collection + % vs yesterday
  const collectionByDay = new Map(last7Days.map((d) => [d.date, 0]));
  for (const p of approvedPaymentsLast7) {
    const pDate = getKarachiDateString(new Date(p.createdAt));
    if (collectionByDay.has(pDate)) {
      collectionByDay.set(pDate, collectionByDay.get(pDate) + (p.amount || 0));
    }
  }
  const todayAmount = collectionByDay.get(todayStr) || 0;
  const yesterdayAmount = collectionByDay.get(yesterdayStr) || 0;
  const changePercent =
    yesterdayAmount > 0
      ? Math.round(((todayAmount - yesterdayAmount) / yesterdayAmount) * 100)
      : todayAmount > 0
        ? 100
        : 0;

  // 2. Today's Attendance
  const presentToday = todayStudentAttendance.filter(
    (a) => a.status === 'present' || a.status === 'late'
  ).length;
  const attendancePct =
    totalActiveStudents > 0 ? Math.round((presentToday / totalActiveStudents) * 100) : 0;

  // 3. Overdue Fees
  const overdueCandidates = [...unpaidVouchers, ...partialVouchers].filter(
    (v) => v.dueDate && new Date(v.dueDate) < todayBounds.start
  );
  const overdueAmount = overdueCandidates.reduce(
    (sum, v) => sum + Math.max(0, (v.total || 0) - (v.paidAmount || 0)),
    0
  );
  const overdueStudentCount = new Set(overdueCandidates.map((v) => v.studentId.toString())).size;

  // 4. 7-Day Collection series
  const sevenDayCollection = last7Days.map((d) => ({
    date: d.date,
    dayLabel: d.dayLabel,
    amount: collectionByDay.get(d.date) || 0,
  }));
  const weekTotal = sevenDayCollection.reduce((sum, d) => sum + d.amount, 0);

  // 5. Pending Payments (5 latest)
  const pendingPayments = pendingPaymentsDocs.map((p) => {
    const fullName = p.studentId?.fullName || 'Student';
    const initials = fullName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('');
    return {
      _id: p._id,
      studentName: fullName,
      studentInitials: initials,
      rollNo: p.studentId?.rollNo || '',
      voucherNo: p.voucherId?.voucherNo || '—',
      amount: p.amount,
      method: p.method,
      transactionId: p.transactionId || '—',
      createdAt: p.createdAt,
    };
  });

  // 6. Week Attendance (students & teachers, 7 days ending today)
  const studentWeek = buildWeekStrip(
    last7Days,
    weekAttendanceRecords.filter((r) => r.personType === 'student'),
    offDays
  );
  const teacherWeek = buildWeekStrip(
    last7Days,
    weekAttendanceRecords.filter((r) => r.personType === 'teacher'),
    offDays
  );

  // Also ensure Teacher model is referenced for future active count if needed
  const activeTeachersCount = await Teacher.countDocuments({ status: 'active' });

  const summary = {
    todayCollection: {
      amount: todayAmount,
      yesterdayAmount,
      changePercent,
    },
    pendingApprovalsCount,
    todayAttendance: {
      present: presentToday,
      total: totalActiveStudents,
      percentage: attendancePct,
    },
    overdueFees: {
      amount: overdueAmount,
      studentCount: overdueStudentCount,
    },
    sevenDayCollection,
    weekCollectionTotal: weekTotal,
    pendingPayments,
    recentActivity: [
      ...recentScans.map((s) => ({
        id: `scan-${s._id}`,
        title: `${s.personType === 'teacher' ? 'Teacher' : 'Student'} check-in (${s.status})`,
        timestamp: s.checkInAt,
      })),
      ...recentApprovedPayments.map((p) => ({
        id: `pay-${p._id}`,
        title: `Payment approved: Rs. ${(p.amount || 0).toLocaleString('en-PK')} (${p.studentId?.rollNo || 'Student'})`,
        timestamp: p.createdAt,
      })),
    ]
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
      .slice(0, 5),
    weekAttendance: {
      students: studentWeek,
      teachers: teacherWeek,
    },
    activeTeachersCount,
    generatedAt: now.toISOString(),
  };

  cachedSummary = summary;
  cachedAt = Date.now();
  return summary;
}

module.exports = {
  getDashboardSummary,
  clearDashboardCache,
};
