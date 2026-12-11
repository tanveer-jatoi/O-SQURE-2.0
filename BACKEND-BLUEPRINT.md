# Osqure for Education: Backend Blueprint (database, API, rules)

Version 1.0 (final, locked) · Date: 3 December 2026

This document is the reference for the database, API and business rules. The Admin Web is already built. The mobile app is described in `MOBILE-APP-SPEC.md`. If something is not written here, keep it simple and ask before adding it. **If this file and `AGENTS.md` disagree, `AGENTS.md` wins.**

---

## CHANGES SINCE v1.0 (these win over anything written further down)

- **Fees in the student form:** `students.parentPhone`, `registrationFee`, `openingBalance`, `feeStartMonth`, and `Enrollment.feeAmount` with immediate first voucher generation (`monthly`, `registration`, `previous_dues` lines).
- **Overdue collection:** `GET /fees/vouchers?overdue=true` sorted by `daysOverdue` descending, with `totalOverdue` and parent/student phone numbers.
- **Demo seed:** `npm run seed:demo` (dev only) and `npm run seed:demo -- --remove`.

1. **Teacher on the Admin Web has FIXED access** (no "Can access" checkboxes): edit own profile (phone, address, password), see own assigned batches, see the students of those batches, give marks (for example 35 out of 100) and see marks. Nothing else. The "Can access" checkboxes apply only to extra admin users (for example an accountant). Section 5 below is superseded for teachers.
2. **Marks is a v1 module.** Collection `marks { studentId, batchId, title, totalMarks (default 100), obtainedMarks, date, enteredBy, updatedBy }`, unique (studentId, batchId, title, date). Admin can create, edit and delete any entry. A teacher can create and edit entries only for own batches and only own entries, and cannot delete.
3. **Students never log in on the Admin Web.** App login is `POST /auth/login { identifier, password, client }` with `client: "web"` (admin and teacher only) or `"app"` (student by roll number, teacher by email or employee ID). `users.loginId` = roll number for students. The admin creates or resets the app login from the student profile (temporary password shown once, `mustChangePassword`). Student and teacher self-service endpoints are under `/me/*` and `/teacher/*` (see `MOBILE-APP-SPEC.md`).
4. **Email provider is Gmail SMTP via nodemailer** (`EMAIL_PROVIDER=gmail`, `EMAIL_USER`, `EMAIL_APP_PASSWORD`, `EMAIL_FROM`). Only password reset and password changed emails are sent. Resend and Brevo (section 3) remain optional for later.
5. **Roll numbers:** new students use the series `OSQ-0001` (4 digits that grow naturally); imported students keep their old IDs exactly.
6. **Audit log:** TTL index deletes entries after 180 days; log only the important actions (see `AGENTS.md` section 6), never QR scans.
7. **Security Standard (see `AGENTS.md` section 6):** Argon2id with a pepper, strong password policy, admin-only TOTP MFA. Passwords are never hashed with SHA-256; SHA-256 is used only for long random tokens.
9. **Tickets module (new):** collection `tickets` for the student app modules Feedback, Query, Requests, Suggestion, Complain and Support (see `MOBILE-APP-SPEC.md` section 5). Student routes `/me/tickets`, admin routes `/tickets`, Admin Web page "Tickets", permission key `tickets`.
10. **Admin can log in on the mobile app** (`client: "app"`) with the same permissions as on the web. This replaces the older rule "admin never uses the app". Admin MFA (planned) applies to the app as well.
11. **Placements** in the app are announcements with category `placement`; no new collection.
8. **Hidden in v1:** Timetable, Leave Requests, Reports. Student has only a **Parent name** (no parent phone, no parent login).

---

## 1. Product in one paragraph

Osqure is a school/academy management system for **under 1,000 students, ~30 teachers, ~100 concurrent users**. One backend (`/api/v1`) serves the **Admin Web** now and a **Mobile App** later (Phase 2). Everything the app does must show up on the Admin Web automatically, because both use the same API and the same database.

## 2. Locked decisions

| Topic | Decision |
|---|---|
| Roles | Only **admin**, **teacher**, **student**. There is **no parent role and no parent login**. "Parent name" is just a text field on the student form. |
| Language / money / time | English only · PKR as whole numbers (no decimals), shown as `Rs. 12,500` · timezone `Asia/Karachi` |
| Database | MongoDB Atlas **free (M0)** |
| Attendance | **One permanent QR per person. The QR text is just the roll number / employee ID.** Scanned at reception by a USB QR scanner. No GPS, no rotating QR, no device lock. Same idea as the old system. |
| Old data | Old students keep **the same roll number, name and data** (import script, section 8). Only **new** students get new numbers. |
| Notifications | **Email only**, and only for password reset in v1. No push/SMS/WhatsApp. |
| Forgot password | Email link, valid 15 minutes, single use. |
| Fees | Monthly vouchers on the 1st, due on the 10th, partial payments, late fine, discounts. |
| Payments | Cash, Bank, JazzCash, Easypaisa (transaction ID). |
| Live updates | Admin Web auto-refreshes data every **30 seconds** (polling). No WebSockets. |
| Files | **No file uploads in v1** (no photos, no payment proof images). The Atlas free tier is only 512 MB. |
| Tailwind | **Installed locally via npm. Never the CDN.** Fonts and icons are also installed locally. |

## 3. Tech stack and dependencies

Node.js 20 LTS or newer. Use **npm workspaces**. Use **CommonJS** in the API (simplest with Jest).

### API (`apps/api`)

```
npm i express cors helmet express-rate-limit cookie-parser mongoose zod argon2 jsonwebtoken node-cron pdfkit dotenv
npm i -D jest supertest mongodb-memory-server nodemon
```

- Set `mongoose.set('sanitizeFilter', true)` and validate every request body/query with Zod (strict objects) to block NoSQL injection.
- Email goes through a small adapter `services/email.js` that calls the provider's HTTP API with `fetch`. Default provider **Resend** (3,000/month, 100/day, no branding); **Brevo** (300/day, adds a "Sent with Brevo" footer) can be selected with `EMAIL_PROVIDER`. A verified sending domain (SPF + DKIM) is required in production.

### Admin Web (`apps/admin-web`)

```
npm create vite@latest admin-web -- --template react
npm i react-router-dom @tanstack/react-query recharts qrcode react-hook-form zod @hookform/resolvers @fontsource/inter material-symbols
npm i -D tailwindcss@3 postcss autoprefixer @tailwindcss/forms @tailwindcss/container-queries
```

- Tailwind is configured in `apps/admin-web` (already built with the approved colours).
- Import fonts locally in `src/main.jsx`: `@fontsource/inter/400.css`, `/500.css`, `/600.css`, `/700.css`, and `material-symbols/outlined.css`. Do **not** add any `<link>` or `<script>` to Google Fonts or `cdn.tailwindcss.com`.
- Use `fetch` (small wrapper) for API calls. TanStack Query with `refetchInterval: 30000` on dashboard and list pages.

## 4. Repository structure

```
osquare/
  package.json            (workspaces: apps/*)
  AGENTS.md, BACKEND-BLUEPRINT.md, MOBILE-APP-SPEC.md, reference/   (project root)
  apps/
    api/
      src/
        config/           env.js, db.js, constants.js
        models/           one file per collection (section 6)
        validators/       Zod schemas
        routes/           auth, users, students, teachers, courses, batches,
                          enrollments, attendance, fees, salary, dashboard,
                          announcements, audit, settings
        controllers/      thin handlers
        services/         auth, vouchers, payments, attendance, salary, email, counters
        middleware/       auth, requireRole, requirePermission, validate, rateLimit, errorHandler, audit
        jobs/             monthlyVouchers.js, lateFines.js, markAbsent.js
        utils/            hash.js, tokens.js, money.js, dates.js, crypto.js
        scripts/          seedAdmin.js, importStudents.js, backup.md
      tests/
      .env.example
    admin-web/
      public/             osqure-logo.svg, favicon
      src/                (already built)
```

## 5. Users, roles and "Can access" permissions

- `role` is one of `admin | teacher | student`.
- Each user has `permissions: []`, a list of sections they can open. Valid keys:
  `students, teachers, batches, attendance, fees, salary, announcements, audit, settings`.
- The first admin (seed) has `permissions: ["*"]` (everything). Other users only get what an admin ticks.
- **Add User form** (admin and teacher users): Name, Email, Phone, Role, and a **"Can access"** checkbox list. When the role is picked, sensible defaults are pre-ticked (teacher → `attendance`, `batches`), and the admin can change them. Students do **not** get checkboxes.
- Server rule: every route checks `requireRole(...)` and `requirePermission('<section>')`. The web sidebar only shows items the user has. Hiding in the UI is a convenience; the server check is the real protection.

## 6. MongoDB collections

Dates for attendance are strings `YYYY-MM-DD` (Karachi time). Money fields are integers (PKR). Every collection has `createdAt`, `updatedAt`.

| Collection | Fields | Indexes |
|---|---|---|
| **users** | email, phone, passwordHash, role, permissions[], status (active/disabled/locked), mustChangePassword, failedLoginCount, lockUntil, lastLoginAt | email unique, phone unique sparse |
| **passwordResets** | userId, tokenHash, expiresAt, usedAt, ip | TTL on expiresAt, tokenHash |
| **refreshTokens** | userId, tokenHash, family, expiresAt, revokedAt, userAgent, ip | TTL on expiresAt, tokenHash |
| **students** | **rollNo (string, the QR text)**, fullName, **parentName**, phone, email (optional), dob, gender, address, status (active/frozen/dropped/completed), discount {type, value, reason}, joinedAt, importedFromOld (bool), userId (optional, Phase 2) | rollNo unique (case-insensitive collation), text on fullName+phone |
| **teachers** | userId, employeeId (string, the QR text, e.g. `OSQ-T-001`), fullName, phone, cnicEncrypted, cnicLast4, joiningDate, monthlySalary, status | employeeId unique, userId unique |
| **courses** | name, monthlyFee, isActive | name unique |
| **batches** | name, courseId, teacherId, days[], startTime, endTime, room, capacity, startDate, status | teacherId, courseId |
| **enrollments** | studentId, batchId, status, feeAmount, discount, joinedAt, leftAt | (studentId, batchId) unique for active |
| **attendance** | personType (student/teacher), personId, date, checkInAt, status (present/late/absent/leave), source (scanner/manual), correctedBy, correctionReason | (personType, personId, date) unique, date |
| **feeVouchers** | voucherNo (`OSQ-YYYY-00001`), studentId, month (`YYYY-MM`), lines [{enrollmentId, batchId, amount}], discount, fine, total, paidAmount, dueDate, status (unpaid/partial/paid/cancelled), cancelledReason | voucherNo unique, (studentId, month) unique |
| **payments** | voucherId, studentId, amount, method (cash/bank/jazzcash/easypaisa), transactionId, status (pending/approved/rejected/reversed), reviewedBy, reviewedAt, rejectReason | transactionId unique sparse, status, voucherId |
| **receipts** | receiptNo (`OSQ-R-YYYY-00001`), paymentId, voucherId, amount, issuedAt | receiptNo unique, paymentId unique |
| **salaryPayments** | teacherId, month, workingDays, lateDays, absentDays, deductedDays, gross, deduction, net, paidAt, method | (teacherId, month) unique |
| **announcements** | title, message (markdown), audience (all/students/teachers/batches), batchIds[], category, priority, status (draft/published/archived), createdBy | status |
| **emailLogs** | to, template, status, providerMessageId, error | createdAt |
| **auditLogs** | actorId, role, action, entityType, entityId, before, after, ip, userAgent | createdAt, actorId. **Append-only** (no update/delete route; app DB user cannot delete) |
| **counters** | key (e.g. `voucher-2026`, `receipt-2026`, `rollNo`), value | key unique |
| **settings** (one doc) | dueDay (10), lateFine {type: flat/perDay, amount}, officialCheckIn ("09:00"), graceMinutes (10), offDays (e.g. ["Sun"]), rollNoPrefix, nextRollNo, absentCutoff ("23:00") | single doc |

Sequences (voucher, receipt, roll number) always use an atomic `findOneAndUpdate({key}, {$inc:{value:1}}, {upsert:true, new:true})` on `counters`.

## 7. Business rules

### 7.1 Attendance (QR at reception)
- QR content = `students.rollNo` or `teachers.employeeId`. Nothing else is encoded.
- Reception PC opens `/gate`. The USB scanner types the code and presses Enter. The page sends `POST /attendance/scan { code }`.
- Server looks up the code (trim, case-insensitive) in students, then teachers.
- Only `active` people can be marked. Frozen/dropped/completed return a clear message.
- **First scan of the day** creates the record: `present` if time ≤ `officialCheckIn + graceMinutes`, otherwise `late`. A second scan the same day does **not** change anything and returns "Already marked at hh:mm".
- Response includes: name, roll number, status, time. The gate screen shows the **name big** so the reception person can see who is holding the card.
- **Absent marking job** (`markAbsent.js`, daily at `absentCutoff`): on working days (not in `offDays`), every active teacher and every active student with an active enrollment in a batch that runs today, who has no record, gets `absent`. Approved leave is set manually (`leave`) by an admin before or after (correction), and the job must not overwrite an existing record.
- **Admin correction**: change a status with a mandatory reason. It writes an audit log.
- In the UI, **Late counts as Present with a "Late" tag.** Colours: Present = blue `#1f4fd8`, Absent = red, Off day / Leave = grey.

### 7.2 Fees
- `monthlyVouchers.js` runs on the 1st (and catches up on boot if missed): one voucher per student per month, one line per active enrollment (`feeAmount` minus enrollment discount) minus student discount. Unique `(studentId, month)` makes it safe to run twice.
- `lateFines.js` runs daily after `dueDay`: adds the fine once per unpaid/partial voucher.
- **Record payment** (admin): amount, method, transaction ID (for bank/JazzCash/Easypaisa). In a **single MongoDB transaction**: create payment as `approved`, update `voucher.paidAmount/status`, create the receipt. Partial payments are allowed and cannot exceed the balance.
- **Pending approval flow** (used when the app sends payments in Phase 2): payment starts `pending`; admin approves (same transaction as above) or rejects with a reason. The web UI for this is built now (the dashboard has the card), it is simply empty until the app exists.
- Receipt and voucher PDFs via `pdfkit`.

### 7.3 Teacher salary
- `workingDays` = days in the month minus `offDays`.
- `dailyRate = monthlySalary / workingDays`.
- Deducted days = `floor(lateDays / 3)` + unapproved absences. Approved leave = no deduction.
- `net = monthlySalary - round(dailyRate × deductedDays)`.
- Salary page shows the calculation per teacher for a chosen month, with a **"Mark as paid"** button that saves a `salaryPayments` row. Keep it a simple table.

### 7.4 Announcements (v1)
Create, list, edit, archive. Stored only (visible in the mobile app in Phase 2). **No email sending in v1.**

## 8. Old students: import, keep the same IDs

- `npm run import:students -- ./students.csv` (template: `reference/students-import-template.csv`).
- Columns: `rollNo, fullName, parentName, phone, address, dob, gender, course, batch, status`.
- **`rollNo` is copied exactly as given.** Upsert by `rollNo`, set `importedFromOld: true`. Create missing courses/batches by name, then enrollments.
- `--dry-run` prints what would happen (new / updated / errors) without writing. Always run a dry run first. Output a summary and a list of rejected rows.
- After import, `settings.nextRollNo` and `rollNoPrefix` are set by the admin in Settings, so **new students get a fresh number series** that cannot clash with old IDs. The system refuses to create a roll number that already exists.
- **Before building the scanner, check the old card:** scan one old student card into Notepad and note exactly what text the QR contains. If it is only the roll number, everything works as written. If it has a prefix/suffix, add one `normalizeCode()` function and nothing else changes.

## 9. API (all under `/api/v1`)

| Area | Endpoints |
|---|---|
| Health | `GET /health` |
| Auth | `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `POST /auth/change-password` |
| Users | `GET/POST /users`, `GET/PATCH /users/:id` (role, status, permissions), `POST /users/:id/reset-password` |
| Students | `GET/POST /students`, `GET/PATCH /students/:id`, `GET /students/next-roll-no` |
| Teachers | `GET/POST /teachers`, `GET/PATCH /teachers/:id` |
| Courses, Batches, Enrollments | standard CRUD, `POST /batches/:id/enroll`, `POST /enrollments/:id/leave` |
| Attendance | `POST /attendance/scan`, `GET /attendance?date=&type=`, `GET /attendance/week?type=`, `PATCH /attendance/:id` (correction with reason) |
| Fees | `GET /fees/vouchers`, `POST /fees/vouchers/generate`, `GET /fees/vouchers/:id/pdf`, `POST /fees/payments` (record), `GET /fees/payments?status=`, `POST /fees/payments/:id/approve`, `POST /fees/payments/:id/reject`, `GET /fees/receipts/:id/pdf` |
| Salary | `GET /salary?month=YYYY-MM`, `POST /salary/:teacherId/pay` |
| Dashboard | `GET /dashboard/summary` (cached 60 s on the server) |
| Announcements | CRUD |
| Audit | `GET /audit` (read only) |
| Settings | `GET/PATCH /settings` |

Lists support `page`, `limit`, `q` (search), and filters. Errors use one shape: `{ error: { code, message, details? } }`.

`GET /dashboard/summary` returns: today's collection (+ % vs yesterday), pending approvals count, today's attendance (present / total), overdue fees (amount + student count), 7-day collection series, 5 latest pending payments, 5 recent activity items, and the week attendance (students and teachers, per day: present, absent, off).

## 10. Security checklist

- Passwords: **Argon2id**. Minimum 8 characters. Never logged.
- Access token JWT 15 min (kept in memory in the web app). Refresh token 7 days, **rotating**, stored hashed, sent as an **httpOnly + Secure + SameSite cookie**. Reuse of an old refresh token revokes the whole family. If API and web are on different domains use `SameSite=None; Secure` and CORS with `credentials: true` and an exact-origin allowlist.
- Login lockout: 5 wrong tries → locked 15 minutes. Rate limits: strict on `/auth/*`, normal elsewhere.
- `helmet`, CORS allowlist, Zod validation on every route, `sanitizeFilter`, JSON body size limit.
- RBAC + permission middleware on every route. Teachers can never reach admin endpoints.
- Teacher CNIC encrypted with AES-256-GCM (key in `.env`), only the last 4 digits shown.
- Audit log for: login/logout failures, user create/edit/permission change, password reset, student/teacher edits, attendance corrections, payments, receipts, settings changes.
- Secrets only in `.env` (never committed). `.env.example` is committed. Production is HTTPS only.
- Atlas free tier cannot use private endpoints, so: a long random database password, **one app database user with only readWrite on `osquare_prod`**, and the IP allowlist as tight as the host allows.

## 11. Forgot password (web, email)

1. `POST /auth/forgot-password { email }` always replies with the same message ("If this email exists, a reset link has been sent"), whether the email exists or not. Rate-limited per IP and per email.
2. If the user exists: create `crypto.randomBytes(32)` token, store only its **SHA-256 hash** with `expiresAt = now + 15 min`, email `https://<ADMIN_WEB_URL>/reset-password?token=...`.
3. `POST /auth/reset-password { token, newPassword }`: hash the token, find it, check not expired and not used, set the new Argon2id password, mark the token used, **revoke all refresh tokens** for that user, clear lockout, email "Your password was changed". Log it in the audit log.
4. Phase 2 (mobile) will use a 6-digit code with max 5 attempts, same expiry.

## 12. Environment variables (`.env.example`)

```
NODE_ENV=development
PORT=4000
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/osquare_dev
JWT_ACCESS_SECRET=change-me
JWT_REFRESH_SECRET=change-me
CNIC_ENCRYPTION_KEY=64-hex-chars
ADMIN_WEB_URL=http://localhost:5173
CORS_ORIGINS=http://localhost:5173
EMAIL_PROVIDER=resend
EMAIL_API_KEY=
EMAIL_FROM="Osqure <no-reply@yourdomain.com>"
SEED_ADMIN_EMAIL=admin@example.com
SEED_ADMIN_PASSWORD=change-me-now
TZ=Asia/Karachi
```

Atlas databases: `osquare_dev`, `osquare_prod`. Tests use `mongodb-memory-server` (no Atlas needed).

## 13. Build order (one step at a time; each step ends with passing tests)

| Step | What | Done when |
|---|---|---|
| 0 | Monorepo, npm workspaces, ESLint/Prettier, `.env.example`, git ignore | `npm install` works from the root |
| 1 | Atlas connection, `GET /health`, all models + indexes, `seedAdmin.js`, `counters` helper | health returns ok; seed creates the owner admin; indexes exist |
| 2 | Auth: login, lockout, refresh rotation + reuse detection, logout, me, forgot/reset password (email adapter), change password | Jest + Supertest cover each happy and failure path |
| 3 | `requireRole`, `requirePermission`, append-only audit middleware, error handler, rate limits | unauthorised access tests pass |
| 4 | CRUD APIs: users (with permissions), students (with `next-roll-no`), teachers, courses, batches, enrollments, settings + `importStudents.js` | import dry-run and real run tested with the template CSV |
| 5 | Admin Web shell: Vite + local Tailwind, login, forgot/reset pages, layout (sidebar + header), protected routes, permission-aware menu | built; no CDN requests in the network tab |
| 6 | Pages: Students (list, add/edit form with Parent name, profile, **Print QR card**), Teachers, Batches (+courses), Users ("Can access" form) | works against Atlas |
| 7 | Attendance: `/attendance/scan`, `/gate` page, absent job, week view page, manual correction | scanner typing + Enter marks attendance; second scan says "Already marked" |
| 8 | Fees: vouchers job, generate button, record payment (transaction), approvals list, receipts and voucher PDF, late-fine job | a payment and its receipt are created atomically |
| 9 | Salary page and `salaryPayments` | numbers match the rules in 7.3 |
| 10 | Dashboard with real data and 30 s refresh | every card and chart is live |
| 11 | Announcements, Audit Logs page, Settings page | |
| 12 | Hardening, production env, deploy, weekly `mongodump` backup instructions | security checklist reviewed |
| Phase 2 | Mobile app (Expo React Native) for student and teacher, same `/api/v1` | after the web is stable |

## 14. Background jobs

Use `node-cron` in the API process with timezone `Asia/Karachi`. Every job must be **idempotent** (safe to run twice) and must **catch up on boot** (for example, if the server was asleep on the 1st, create the month's vouchers on the next start). Free hosts may sleep; do not assume the process is always up.

## 15. Backups

Atlas free-tier backup support is unclear in the documentation, so do not rely on it. Add a documented weekly `mongodump` (to a safe place outside the server) and test one restore.

## 16. Not in v1 (do not build)

Parent role/login, GPS, rotating QR, device lock, push/SMS/WhatsApp, announcement emails, voucher emails, file uploads (photos, payment proof), timetable page, leave-request workflow, reports page, WebSockets, mobile app. These menu items can exist in the prototype but must be **hidden** in v1.