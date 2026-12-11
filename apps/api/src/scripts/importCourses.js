require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { connectDb, disconnectDb } = require('../config/db');
const { Course } = require('../models');

function parseCsvLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseCsv(text) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];
  const headers = parseCsvLine(lines[0]).map((h) => h.trim());
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const values = parseCsvLine(lines[i]);
    const row = {};
    headers.forEach((h, idx) => {
      row[h] = values[idx] !== undefined ? values[idx] : '';
    });
    rows.push({ lineNumber: i + 1, data: row });
  }
  return rows;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function importCoursesFromCsv(csvText, { dryRun = false } = {}) {
  const rows = parseCsv(csvText);
  const summary = {
    created: 0,
    updated: 0,
    skipped: 0,
    errors: [],
    warnings: [],
  };

  for (const { lineNumber, data } of rows) {
    const name = String(data.name || '').trim();
    if (!name) {
      summary.skipped++;
      summary.errors.push(`Line ${lineNumber}: missing course name`);
      continue;
    }

    const monthlyFee = data.monthlyFee === '' || data.monthlyFee === undefined ? 0 : Number(data.monthlyFee);
    if (!Number.isInteger(monthlyFee) || monthlyFee < 0) {
      summary.skipped++;
      summary.errors.push(`Line ${lineNumber} (${name}): monthlyFee must be a non-negative integer`);
      continue;
    }

    const registrationFee =
      data.registrationFee === '' || data.registrationFee === undefined
        ? 0
        : Number(data.registrationFee);
    if (!Number.isInteger(registrationFee) || registrationFee < 0) {
      summary.skipped++;
      summary.errors.push(`Line ${lineNumber} (${name}): registrationFee must be a non-negative integer`);
      continue;
    }

    let durationMonths = null;
    if (data.durationMonths !== '' && data.durationMonths !== undefined) {
      durationMonths = Number(data.durationMonths);
      if (!Number.isInteger(durationMonths) || durationMonths < 1) {
        summary.skipped++;
        summary.errors.push(`Line ${lineNumber} (${name}): durationMonths must be a positive integer`);
        continue;
      }
    }

    if (monthlyFee === 0) {
      summary.warnings.push(`Warning: "${name}" has monthlyFee 0 (fee not set)`);
    }

    const payload = {
      name,
      category: String(data.category || '').trim(),
      durationMonths,
      monthlyFee,
      registrationFee,
      schedule: String(data.schedule || '').trim(),
      isActive: true,
    };

    const existing = await Course.findOne({
      name: new RegExp(`^${escapeRegex(name)}$`, 'i'),
    });

    if (existing) {
      if (!dryRun) {
        Object.assign(existing, payload);
        await existing.save();
      }
      summary.updated++;
    } else {
      if (!dryRun) {
        await Course.create(payload);
      }
      summary.created++;
    }
  }

  return summary;
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const fileArg = args.find((a) => !a.startsWith('--'));
  if (!fileArg) {
    console.error('Usage: npm run import:courses -- <path-to-csv> [--dry-run]');
    process.exit(1);
  }

  const resolvedPath = path.resolve(process.cwd(), fileArg);
  const csvText = fs.readFileSync(resolvedPath, 'utf8');

  await connectDb();
  try {
    const summary = await importCoursesFromCsv(csvText, { dryRun });
    console.log(dryRun ? '=== DRY RUN SUMMARY ===' : '=== IMPORT SUMMARY ===');
    console.log(
      `Created: ${summary.created}, Updated: ${summary.updated}, Skipped: ${summary.skipped}, Errors: ${summary.errors.length}`
    );
    summary.warnings.forEach((w) => console.warn(w));
    summary.errors.forEach((e) => console.error(e));
  } finally {
    await disconnectDb();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { importCoursesFromCsv };
