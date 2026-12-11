require('dotenv').config();
const mongoose = require('mongoose');
const { connectDb, disconnectDb } = require('../config/db');
const {
  Course,
  Batch,
  Teacher,
  User,
  Student,
  Enrollment,
  FeeVoucher,
  Payment,
  Receipt,
  Attendance,
} = require('../models');
const { hashPassword } = require('../utils/hash');

function daysAgo(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d;
}

function daysFromNow(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d;
}

async function seedDemoData() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to run seed:demo in production (NODE_ENV=production).');
  }

  await removeDemoData();

  const [course1, course2, course3] = await Course.create([
    {
      name: 'DEMO Web Development',
      category: 'Software',
      durationMonths: 6,
      monthlyFee: 8000,
      registrationFee: 2000,
      schedule: '2 hrs / 3 days a week',
      isActive: true,
    },
    {
      name: 'DEMO Graphic Design',
      category: 'Design',
      durationMonths: 4,
      monthlyFee: 6000,
      registrationFee: 1500,
      schedule: '2 hrs / 3 days a week',
      isActive: true,
    },
    {
      name: 'DEMO Spoken English',
      category: 'Languages',
      durationMonths: 3,
      monthlyFee: 4500,
      registrationFee: 1000,
      schedule: '1.5 hrs / 3 days a week',
      isActive: true,
    },
  ]);

  const teacherUser = await User.create({
    email: 'demo.teacher@osqure.local',
    passwordHash: await hashPassword('DemoPass123!'),
    role: 'teacher',
    fullName: 'DEMO Sir Kamran',
    loginId: 'DEMO-T01',
    status: 'active',
  });

  const teacher = await Teacher.create({
    userId: teacherUser._id,
    employeeId: 'DEMO-T01',
    fullName: 'DEMO Sir Kamran',
    phone: '03001112233',
    email: 'demo.teacher@osqure.local',
    monthlySalary: 45000,
    status: 'active',
  });

  const [batch1, batch2] = await Batch.create([
    {
      name: 'DEMO Morning Batch A',
      courseId: course1._id,
      teacherId: teacher._id,
      days: ['Mon', 'Wed', 'Fri'],
      startTime: '09:00',
      endTime: '11:00',
      room: 'Room 1',
      capacity: 30,
      status: 'active',
    },
    {
      name: 'DEMO Evening Batch B',
      courseId: course2._id,
      teacherId: teacher._id,
      days: ['Tue', 'Thu', 'Sat'],
      startTime: '16:00',
      endTime: '18:00',
      room: 'Room 2',
      capacity: 30,
      status: 'active',
    },
  ]);

  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const demoSpecs = [
    { rollNo: 'DEMO-0001', fullName: 'Ali Raza', parentName: 'Raza Khan', parentPhone: '03001000001', phone: '03111000001', state: 'paid' },
    { rollNo: 'DEMO-0002', fullName: 'Sara Ahmed', parentName: 'Ahmed Ali', parentPhone: '03001000002', phone: '03111000002', state: 'partial' },
    { rollNo: 'DEMO-0003', fullName: 'Bilal Hassan', parentName: 'Hassan Shah', parentPhone: '03001000003', phone: '03111000003', state: 'unpaid_future' },
    { rollNo: 'DEMO-0004', fullName: 'Ayesha Noor', parentName: 'Noor Muhammad', parentPhone: '03001000004', phone: '03111000004', state: 'overdue_5' },
    { rollNo: 'DEMO-0005', fullName: 'Usman Tariq', parentName: 'Tariq Mahmood', parentPhone: '03001000005', phone: '03111000005', state: 'overdue_20' },
    { rollNo: 'DEMO-0006', fullName: 'Zainab Fatima', parentName: 'Farooq Iqbal', parentPhone: '03001000006', phone: '03111000006', state: 'overdue_45_fine' },
    { rollNo: 'DEMO-0007', fullName: 'Hamza Siddiqui', parentName: 'Imran Siddiqui', parentPhone: '03001000007', phone: '03111000007', state: 'previous_dues' },
    { rollNo: 'DEMO-0008', fullName: 'Hira Malik', parentName: 'Malik Aslam', parentPhone: '03001000008', phone: '03111000008', state: 'paid' },
  ];

  for (let i = 0; i < demoSpecs.length; i++) {
    const spec = demoSpecs[i];
    const batch = i % 2 === 0 ? batch1 : batch2;
    const course = i % 2 === 0 ? course1 : course2;
    const openingBalance = spec.state === 'previous_dues' ? 3500 : 0;

    const student = await Student.create({
      rollNo: spec.rollNo,
      fullName: spec.fullName,
      parentName: spec.parentName,
      parentPhone: spec.parentPhone,
      phone: spec.phone,
      status: 'active',
      openingBalance,
    });

    const enrollment = await Enrollment.create({
      studentId: student._id,
      batchId: batch._id,
      feeAmount: course.monthlyFee,
      status: 'active',
    });

    const lines = [
      {
        kind: 'monthly',
        label: `Monthly Fee (${batch.name})`,
        enrollmentId: enrollment._id,
        batchId: batch._id,
        amount: course.monthlyFee,
      },
    ];
    if (openingBalance > 0) {
      lines.push({
        kind: 'previous_dues',
        label: 'Previous Dues / Opening Balance',
        amount: openingBalance,
      });
    }

    const baseTotal = lines.reduce((s, l) => s + l.amount, 0);
    let fine = 0;
    let total = baseTotal;
    let paidAmount = 0;
    let status = 'unpaid';
    let dueDate = daysFromNow(5);

    if (spec.state === 'paid') {
      paidAmount = total;
      status = 'paid';
      dueDate = daysFromNow(5);
    } else if (spec.state === 'partial') {
      paidAmount = Math.floor(total / 2);
      status = 'partial';
      dueDate = daysFromNow(5);
    } else if (spec.state === 'unpaid_future') {
      dueDate = daysFromNow(7);
    } else if (spec.state === 'overdue_5') {
      dueDate = daysAgo(5);
    } else if (spec.state === 'overdue_20') {
      dueDate = daysAgo(20);
    } else if (spec.state === 'overdue_45_fine') {
      dueDate = daysAgo(45);
      fine = 500;
      total += fine;
    } else if (spec.state === 'previous_dues') {
      dueDate = daysAgo(3);
    }

    await FeeVoucher.create({
      voucherNo: `DEMO-V-${String(i + 1).padStart(4, '0')}`,
      studentId: student._id,
      month: currentMonth,
      lines,
      discount: 0,
      fine,
      total,
      paidAmount,
      dueDate,
      status,
    });
  }

  return { courses: 3, batches: 2, teachers: 1, students: 8 };
}

async function removeDemoData() {
  const demoStudents = await Student.find({ rollNo: /^DEMO-/i }).select('_id').lean();
  const studentIds = demoStudents.map((s) => s._id);

  if (studentIds.length > 0) {
    const vouchers = await FeeVoucher.find({ studentId: mongoose.trusted({ $in: studentIds }) })
      .select('_id')
      .lean();
    const voucherIds = vouchers.map((v) => v._id);

    await Promise.all([
      Enrollment.deleteMany({ studentId: mongoose.trusted({ $in: studentIds }) }),
      FeeVoucher.deleteMany({ studentId: mongoose.trusted({ $in: studentIds }) }),
      Payment.deleteMany({ studentId: mongoose.trusted({ $in: studentIds }) }),
      voucherIds.length
        ? Receipt.deleteMany({ voucherId: mongoose.trusted({ $in: voucherIds }) })
        : Promise.resolve(),
      Attendance.deleteMany({ personType: 'student', personId: mongoose.trusted({ $in: studentIds }) }),
      Student.deleteMany({ _id: mongoose.trusted({ $in: studentIds }) }),
    ]);
  }

  const demoTeachers = await Teacher.find({ fullName: /^DEMO /i }).select('_id userId').lean();
  const teacherIds = demoTeachers.map((t) => t._id);
  const teacherUserIds = demoTeachers.map((t) => t.userId).filter(Boolean);
  if (teacherIds.length > 0) {
    await Attendance.deleteMany({ personType: 'teacher', personId: mongoose.trusted({ $in: teacherIds }) });
    await Teacher.deleteMany({ _id: mongoose.trusted({ $in: teacherIds }) });
    if (teacherUserIds.length > 0) {
      await User.deleteMany({ _id: mongoose.trusted({ $in: teacherUserIds }) });
    }
  }

  await Batch.deleteMany({ name: /^DEMO /i });
  await Course.deleteMany({ name: /^DEMO /i });

  return { removedStudents: studentIds.length };
}

async function main() {
  const remove = process.argv.includes('--remove');
  await connectDb();
  try {
    if (remove) {
      const res = await removeDemoData();
      console.log('Removed demo data:', res);
    } else {
      const res = await seedDemoData();
      console.log('Seeded demo data:', res);
    }
  } finally {
    await disconnectDb();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}

module.exports = { seedDemoData, removeDemoData };
