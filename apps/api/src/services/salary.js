const AppError = require('../utils/appError');
const { getKarachiDateString } = require('../utils/dates');
const { Teacher, Attendance, SalaryPayment, Setting } = require('../models');

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function countWorkingDaysInMonth(monthStr, offDays = ['Sun']) {
  const [year, month] = monthStr.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  let workingDays = 0;

  for (let day = 1; day <= daysInMonth; day += 1) {
    const weekday = WEEKDAY_NAMES[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
    if (!offDays.includes(weekday)) {
      workingDays += 1;
    }
  }

  return workingDays;
}

function computeSalaryBreakdown({ monthlySalary, workingDays, lateDays, absentDays }) {
  const gross = Math.round(Number(monthlySalary) || 0);
  const deductedDays = Math.floor(lateDays / 3) + absentDays;
  const dailyRate = workingDays > 0 ? gross / workingDays : 0;
  const rawDeduction = Math.round(dailyRate * deductedDays);
  const deduction = Math.min(gross, Math.max(0, rawDeduction));
  const net = Math.max(0, gross - deduction);

  return {
    workingDays,
    lateDays,
    absentDays,
    deductedDays,
    gross,
    deduction,
    net,
  };
}

async function getSettingsDoc() {
  return Setting.findOneAndUpdate(
    { key: 'default' },
    { $setOnInsert: { key: 'default' } },
    { upsert: true, new: true }
  );
}

async function listMonthlySalaries(monthStr) {
  const month = monthStr || getKarachiDateString().slice(0, 7);
  const settings = await getSettingsDoc();
  const workingDays = countWorkingDaysInMonth(month, settings.offDays || ['Sun']);

  const teachers = await Teacher.find({ status: 'active' }).sort({ fullName: 1 }).lean();
  const monthPrefixRegex = new RegExp(`^${month}-`);

  const [attendanceRecords, paidRecords] = await Promise.all([
    Attendance.find({
      personType: 'teacher',
      date: monthPrefixRegex,
    }).lean(),
    SalaryPayment.find({ month }).lean(),
  ]);

  const paidByTeacher = new Map(paidRecords.map((p) => [p.teacherId.toString(), p]));

  const items = teachers.map((teacher) => {
    const tId = teacher._id.toString();
    const tRecords = attendanceRecords.filter((r) => r.personId.toString() === tId);
    const lateDays = tRecords.filter((r) => r.status === 'late').length;
    const absentDays = tRecords.filter((r) => r.status === 'absent').length;
    const leaveDays = tRecords.filter((r) => r.status === 'leave').length;

    const calc = computeSalaryBreakdown({
      monthlySalary: teacher.monthlySalary,
      workingDays,
      lateDays,
      absentDays,
    });

    const paid = paidByTeacher.get(tId) || null;

    return {
      teacher: {
        _id: teacher._id,
        employeeId: teacher.employeeId,
        fullName: teacher.fullName,
        phone: teacher.phone,
        monthlySalary: teacher.monthlySalary,
      },
      month,
      leaveDays,
      ...calc,
      isPaid: Boolean(paid),
      salaryPayment: paid,
    };
  });

  return { month, workingDays, items };
}

async function markSalaryPaid({ teacherId, month, method = 'cash' }) {
  const teacher = await Teacher.findById(teacherId).lean();
  if (!teacher) {
    throw new AppError('Teacher not found', 404, 'TEACHER_NOT_FOUND');
  }

  const existing = await SalaryPayment.findOne({ teacherId, month }).lean();
  if (existing) {
    throw new AppError(`Salary for ${month} is already marked as paid`, 409, 'ALREADY_PAID');
  }

  const settings = await getSettingsDoc();
  const workingDays = countWorkingDaysInMonth(month, settings.offDays || ['Sun']);
  const monthPrefixRegex = new RegExp(`^${month}-`);

  const tRecords = await Attendance.find({
    personType: 'teacher',
    personId: teacher._id,
    date: monthPrefixRegex,
  }).lean();

  const lateDays = tRecords.filter((r) => r.status === 'late').length;
  const absentDays = tRecords.filter((r) => r.status === 'absent').length;

  const calc = computeSalaryBreakdown({
    monthlySalary: teacher.monthlySalary,
    workingDays,
    lateDays,
    absentDays,
  });

  const payment = await SalaryPayment.create({
    teacherId: teacher._id,
    month,
    ...calc,
    paidAt: new Date(),
    method,
  });

  return payment;
}

module.exports = {
  countWorkingDaysInMonth,
  computeSalaryBreakdown,
  listMonthlySalaries,
  markSalaryPaid,
};
