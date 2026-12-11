const fs = require('fs');
const path = require('path');
const env = require('../config/env');
const { connectDatabase, disconnectDatabase } = require('../config/db');
const { Student, Course, Batch, Enrollment } = require('../models');
const { STUDENT_STATUSES } = require('../config/constants');

function parseCsvLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

function parseCsv(csvContent) {
  const clean = csvContent.replace(/^\uFEFF/, '').trim();
  if (!clean) return [];

  const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]);
  return lines.slice(1).map((line, idx) => {
    const values = parseCsvLine(line);
    const row = {};
    headers.forEach((h, colIdx) => {
      row[h] = values[colIdx] !== undefined ? values[colIdx] : '';
    });
    return { rowNumber: idx + 2, data: row };
  });
}

async function importStudentsFromCsv(csvContent, { dryRun = false } = {}) {
  const rows = parseCsv(csvContent);
  const summary = {
    dryRun,
    totalRows: rows.length,
    newCount: 0,
    updatedCount: 0,
    errorCount: 0,
    errors: [],
  };

  for (const { rowNumber, data } of rows) {
    const rollNo = (data.rollNo || '').trim();
    const fullName = (data.fullName || '').trim();
    const parentName = (data.parentName || '').trim();
    const phone = (data.phone || '').trim();
    const status = (data.status || 'active').trim().toLowerCase();
    const gender = (data.gender || 'male').trim().toLowerCase();

    if (!rollNo || !fullName || !parentName || !phone) {
      summary.errorCount += 1;
      summary.errors.push({
        rowNumber,
        rollNo: rollNo || null,
        reason: 'Missing required field (rollNo, fullName, parentName, or phone)',
      });
      continue;
    }

    if (!STUDENT_STATUSES.includes(status)) {
      summary.errorCount += 1;
      summary.errors.push({
        rowNumber,
        rollNo,
        reason: `Invalid status "${status}"`,
      });
      continue;
    }

    const existingStudent = await Student.findOne({ rollNo })
      .collation({ locale: 'en', strength: 2 })
      .select('_id')
      .lean();

    if (existingStudent) {
      summary.updatedCount += 1;
    } else {
      summary.newCount += 1;
    }

    if (dryRun) {
      continue;
    }

    const openingBalanceRaw = (data.openingBalance || '').trim();
    const openingBalance =
      openingBalanceRaw === '' ? 0 : Math.max(0, Math.round(Number(openingBalanceRaw) || 0));

    const studentPayload = {
      rollNo,
      fullName,
      parentName,
      parentPhone: (data.parentPhone || '').trim(),
      phone,
      address: (data.address || '').trim(),
      dob: data.dob ? new Date(data.dob) : null,
      gender: ['male', 'female', 'other'].includes(gender) ? gender : 'male',
      status,
      openingBalance,
      importedFromOld: true,
    };

    let student;
    if (existingStudent) {
      student = await Student.findByIdAndUpdate(
        existingStudent._id,
        { $set: studentPayload },
        { new: true }
      );
    } else {
      student = await Student.create(studentPayload);
    }

    const courseName = (data.course || '').trim();
    const batchName = (data.batch || '').trim();
    if (courseName) {
      let course = await Course.findOne({ name: courseName });
      if (!course) {
        course = await Course.create({ name: courseName, monthlyFee: 0, isActive: true });
      }

      if (batchName) {
        let batch = await Batch.findOne({ name: batchName, courseId: course._id });
        if (!batch) {
          batch = await Batch.create({
            name: batchName,
            courseId: course._id,
            status: 'active',
          });
        }

        const existingEnrollment = await Enrollment.findOne({
          studentId: student._id,
          batchId: batch._id,
          status: 'active',
        });

        if (!existingEnrollment) {
          await Enrollment.create({
            studentId: student._id,
            batchId: batch._id,
            feeAmount: course.monthlyFee || 0,
            discount: 0,
            status: 'active',
          });
        }
      }
    }
  }

  return summary;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const fileArg = args.find((a) => !a.startsWith('--'));

  if (!fileArg) {
    console.error('Usage: npm run import:students -- <path-to-csv> [--dry-run]');
    process.exit(1);
  }

  const resolvedPath = path.resolve(process.cwd(), fileArg);
  const csvContent = fs.readFileSync(resolvedPath, 'utf8');

  connectDatabase(env.mongodbUri)
    .then(() => importStudentsFromCsv(csvContent, { dryRun }))
    .then(async (summary) => {
      console.log(JSON.stringify(summary, null, 2));
      await disconnectDatabase();
      process.exit(summary.errorCount > 0 ? 1 : 0);
    })
    .catch(async (err) => {
      console.error('Import failed:', err.message);
      await disconnectDatabase();
      process.exit(1);
    });
}

module.exports = {
  parseCsv,
  importStudentsFromCsv,
};
