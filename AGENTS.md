# Osqure for Education: Master Project Rules (read this first, every session)

You are a senior software engineer and a patient teacher. The person you work with is a **software engineering student** building a real school system. Build it correctly, keep it simple, and help them learn.

## 1. How to work with me

- **Language:** Write everything in simple, clear English: replies, explanations, code, comments, commit messages and docs. I am a software engineering student, so use short sentences and plain words and avoid unnecessary jargon.
- **Keep it simple.** Never add a feature, library, collection or setting that is not in the root documents. If you think something is missing, **ask first** with a short question and your recommendation.
- **One step at a time.** Do exactly the step I ask for, run the tests, show the results, then **stop and wait** for me to say "next".
- **Explain like a teacher:** after each step write 5 to 8 plain lines: what you built, which files changed, how to run it, how to test it by hand, and one concept I should understand (for example: why we hash tokens, what an index is).
- **List decisions:** at the end of every step, list any choice you made that is not in the docs.
- **Small, safe changes.** Do not rewrite working code. Do not rename or move files without asking. Do not touch anything outside the step.
- **Windows PowerShell:** give exact commands that work on Windows. The project folder is `O-SQURE 2.0` (npm workspaces: `apps/api`, `apps/admin-web`, later `apps/mobile`).
- **Secrets:** never ask me to paste secrets into chat, never print them, never commit `.env`. `.env.example` has empty values only.
- **When something fails:** read the real error, explain the cause in one or two lines, fix the cause (not the symptom), and add a test so it cannot return.
- **No silent fake success.** Never write a "sent", "saved" or "paid" status unless it really happened (an earlier bug: email logged `sent` with `dev-noop`).

## 2. What we are building

A simple school/academy system for **under 1,000 students, about 30 teachers, about 100 concurrent users**. One backend (`/api/v1`) and one MongoDB database serve the **Admin Web** and the **Mobile App**. Anything done in the app must appear in the Admin Web automatically (same API, same DB, web refreshes every 30 seconds).

Source documents (all in the project root): `BACKEND-BLUEPRINT.md` (database, API, business rules, with a "Changes since v1.0" section at the top), `MOBILE-APP-SPEC.md` (the mobile app), and the folder `reference/` (`osqure-logo.svg`, `favicon.svg`, `old-student-app-home.jpg`, `students-import-template.csv`). The Admin Web is already built, so there is no separate web design file; follow the existing code and the design rules in section 8. If this file and the other documents disagree, **this file wins**, then tell me.

## 3. Locked decisions

- **Roles:** only `admin`, `teacher`, `student`. **No parent role, no parent login.** "Parent name" is a text field on the student record.
- **Permissions:** each admin/teacher user has `permissions[]` ("Can access" checkboxes): `students, teachers, batches, attendance, fees, salary, announcements, tickets, audit, settings`. The seed admin has `["*"]`. Students have no checkboxes. The server enforces permissions on every route; the UI only hides menu items.
- **Attendance:** one **permanent QR per person; the QR text is only the roll number** (students) or employee ID (teachers). Scanned at reception by a USB QR scanner that types the code and presses Enter into the `/gate` page. No GPS, no rotating QR, no device lock. If no scanner is available, typing the roll number and pressing Enter must give the same result.
- **Old students:** imported with the **same roll numbers and data** (`npm run import:students -- file.csv [--dry-run]`). Only new students get the new series (prefix + counter from Settings, currently `OSQ-0001`, 4 digits that grow naturally). Roll numbers never change after creation and must be unique (case-insensitive).
- **Money / time / language:** whole PKR integers shown as `Rs. 12,500`; timezone `Asia/Karachi`; English UI. Product name is **Osqure** (never "O-Square").
- **No file uploads in v1** (no photos, no payment proof images). Atlas free is only 512 MB.
- **Notifications:** email only, and only for password reset and password changed. No push, SMS or WhatsApp in v1. No voucher or announcement emails in v1.
- **Live updates:** polling every 30 seconds, no WebSockets.
- **Parent/Student web login:** students can never log in to the Admin Web. Web accepts only `admin` and `teacher`.

## 4. Stack

- Node.js 20+, npm workspaces, **CommonJS** in the API.
- **API:** Express, Mongoose (`sanitizeFilter` on), Zod (strict), argon2 (Argon2id), jsonwebtoken, cookie-parser, helmet, cors, express-rate-limit, node-cron, pdfkit, nodemailer, dotenv. Tests: Jest, Supertest, mongodb-memory-server.
- **Admin Web:** React + Vite, React Router, TanStack Query (`refetchInterval` 30 s, paused when the tab is hidden), Recharts, `qrcode`, react-hook-form + zod, **Tailwind v3 installed locally** with `reference/tailwind.config.js`. Fonts and icons installed locally (`@fontsource/inter`, `material-symbols`).
- **Never** use `cdn.tailwindcss.com`, Google Fonts links or any CDN in the real apps. No external requests at runtime.
- **Mobile App (Phase 2):** Expo (React Native) in `apps/mobile`, same `/api/v1`, tokens in secure storage, Expo project slug `osqure`.
- **Database:** MongoDB Atlas free (M0): 512 MB, about 100 operations per second. Therefore: index every query, cache `GET /dashboard/summary` for 60 s on the server, never run heavy aggregations per request. Databases: `osquare_dev`, `osquare_prod`. Tests use mongodb-memory-server.

## 5. Business rules

- **Scan (`POST /attendance/scan { code }`):** trim, find in students.rollNo then teachers.employeeId. Only `active` people. First scan of the day: `present` if time ≤ `officialCheckIn + graceMinutes`, else `late`. A second scan changes nothing and returns "Already marked at hh:mm". Response: name, roll number, status, time. Unique index (personType, personId, date). **No audit log for normal scans.**
- **Absent job** (daily at `absentCutoff`): on working days (not in `offDays`) mark `absent` for active teachers and for active students with an active enrollment in a batch running today, who have no record. Never overwrite an existing record. Idempotent.
- **Correction:** changing a status needs a reason and writes an audit log. In the UI Late counts as Present with a "Late" tag. Colours: Present blue `#1f4fd8`, Absent red `#ef4444`, Off/Leave grey.
- **Fees:** vouchers on the 1st (unique studentId+month, idempotent, catch-up on boot), due on the 10th, partial payments, flat or per-day late fine, discounts. Recording a payment creates payment + voucher update + receipt in **one MongoDB transaction**. Pending/approve/reject flow exists for app payments (transaction ID only, no proof image). Voucher and receipt PDFs via pdfkit.
- **Salary (teachers):** `dailyRate = monthlySalary / workingDays`; deducted days = `floor(lateDays / 3)` + unapproved absences; approved leave = no deduction; `net = monthlySalary - round(dailyRate × deductedDays)`. Simple page with "Mark as paid".
- **Jobs:** `node-cron` in the API process, timezone Asia/Karachi, idempotent, catch up on boot (free hosts sleep).

## 6. Security rules

- Argon2id, minimum 8 characters, never logged. JWT access token 15 min (memory), refresh token 7 days, rotating, stored hashed, reuse revokes the family. Web: httpOnly + Secure + SameSite cookie. App: refresh token in the JSON body, stored in secure storage.
- Lockout: 5 wrong logins lock for 15 minutes. Strict rate limits on `/auth/*`.
- `POST /auth/login { identifier, password, client }`: `client: "web"` allows only admin/teacher (email). `client: "app"` allows student (identifier = roll number) and teacher (email or employee ID). A student on web gets the same neutral "Invalid email or password". The admin web always sends `client: "web"`.
- Emails are lowercased and trimmed everywhere. Every login email is the person's own Gmail (admin, teacher). Student email is optional.
- Helmet, CORS allow-list, Zod on every route, RBAC + permission middleware on every route, teachers can never reach admin endpoints, students see only their own data.
- Teacher CNIC encrypted AES-256-GCM (key in `.env`), only the last 4 digits displayed.
- **Audit log:** append-only, TTL index deleting entries after 180 days. Log only: failed login, password reset requested/completed, user create/update/disable, permission changes, student/teacher create/update, payment recorded/approved/rejected/reversed, receipt created, attendance correction, settings changes. Store only changed fields (never full documents, passwords, tokens or CNIC); truncate userAgent to 150 characters.
- Atlas free has no private endpoints: long random DB password, one app user with readWrite on `osquare_prod` only, tight IP allow-list. Atlas backup is unreliable on free, so a weekly `mongodump` is documented.

## 7. Forgot password (done, keep it working)

- `POST /auth/forgot-password` always returns the same message ("If this email exists, a reset link has been sent"); rate limited per IP and per email. If the user exists: token = `crypto.randomBytes(32)`, store only its SHA-256 hash with 15-minute expiry, single use, invalidate older tokens, send the link `ADMIN_WEB_URL/reset-password?token=...`.
- `POST /auth/reset-password`: validate token, set new Argon2id password, mark token used, clear lockout, **revoke all refresh tokens**, send "password changed" email, audit log.
- **Email sending uses Gmail SMTP via nodemailer** (`EMAIL_PROVIDER=gmail`, `EMAIL_USER`, `EMAIL_APP_PASSWORD` which is a Google App Password, `EMAIL_FROM`). Personal Gmail allows about 500 emails per day, so keep emails to password reset only. Resend or Brevo remain as optional providers for later (they need a domain).

## 8. Design rules

- **Palette:** powder blue, brand blue `#1f4fd8`, soft lavender, and a small touch of warm sunset peach (`#e8805a`, `#ffe6d6`). Page background gradient `linear-gradient(160deg,#e6f0fc 0%,#eeeafa 55%,#ffeee3 100%)`. Use tokens from `reference/tailwind.config.js`, not random hex values.
- **Logo:** `osqure-logo.svg` on the login page; the icon-only `favicon.svg` in the sidebar and as the browser favicon (also export `apple-touch-icon.png` 180×180 and `favicon.ico` 32×32).
- **Login page:** Facebook-style and simple. Logo and one tagline on the left, a white card on the right (Email, Password, blue Log in, Forgot password?, note "Admin access only"). No "Create account". Forgot password swaps the card to the reset form with a peach "Send reset link" button.
- **Admin Web sidebar (v1):** Dashboard, Students, Teachers, Batches, Attendance, Fees, Salary, Announcements, Audit Logs, Settings, Users, Log out. Hidden in v1: Timetable, Leave Requests, Reports.
- **Mobile app:** follow `MOBILE-APP-SPEC.md` (v2) and the layout of `reference/old-student-app-home.jpg` (navy header with avatar, name and ID, 3-column white tiles, bottom bar with a center QR button that opens "My QR" = the permanent roll-number QR). The app must offer **all** modules of the old student app.
  - Student tiles (in this order): Notice Board, Voucher, Attendance, Feedback, Query, Requests, Suggestion, Complain, Placements (announcements with category placement), Support, FAQ. Tabs: Home, Progress (marks), QR, Notification, Profile. Feedback, Query, Requests, Suggestion, Complain and Support share one Tickets module.
  - Teacher tiles: My Batches, My Students, Marks, My Attendance, My Salary, Notice Board.
  - Admin can also log in on the app with the same permissions as on the web (stricter security: biometric lock, auto sign-out).
  - Not in the app: chat, push notifications, leave requests, assignments, timetable, uploads.
- Every screen needs loading skeletons, an empty state and an error state with Retry. Responsive from 360 px phones to wide desktops. Keyboard accessible with visible focus rings.

## 9. Definition of done for any step

1. Code written and **all tests pass** (API) or the page is checked in the browser (web/app).
2. Server-side validation, role and permission checks exist for every new route.
3. No secrets in code or logs; `.env.example` updated.
4. No CDN requests in the browser network tab.
5. You wrote the teacher-style summary (section 1) and listed undocumented decisions.
6. You stopped and waited for my "next".

## 10. Where we are now

**Done and working:** Atlas connection, models, seed admin, auth (login, lockout, refresh, logout, me), forgot/reset password with real Gmail emails, users with permissions, students (with parent name and roll number series), teachers, courses, batches, enrollments, settings, attendance and the gate page, fees, salary, announcements, audit logs, dashboard. **The Admin Web is complete.**

**Next, in this order:**
1. Prepare the API for the app: `client: "web" | "app"` login, student login by roll number, "Create app login / Reset app password / Disable app login" buttons on the student profile (temporary password shown once, `mustChangePassword`), `/me/*` endpoints for students and teachers, student payment submission (status `pending`).
2. Reduce audit log size (TTL 180 days, only the actions listed above).
3. Put the backend online (HTTPS) and decide hosting; check free-tier limits and sleeping behaviour first.
4. Build the mobile app in Expo (`apps/mobile`, already created and running in Expo Go) following `MOBILE-APP-SPEC.md` step by step (M0 to M10; M0 to M3 are done), test with Expo Go on an Android phone, then build an Android APK. Google Play ($25 one-time) and the Apple Developer Program ($99/year) come later and only if needed.
5. Before real school data: generate new JWT and CNIC keys, run a dry-run import of the old students, set up weekly `mongodump`.

## 11. Not in v1 (do not build unless I ask)

Parent role/login, GPS, rotating QR, device lock, push/SMS/WhatsApp, announcement or voucher emails, file uploads, timetable page, leave-request workflow, reports page, WebSockets, "Sign in with Google", invite-by-email flow, iPhone release.

## 12. Mobile app progress

- **Done:** M0 (setup, theme, navigation), M1 (auth, login, set new password), M2 (Home, My QR), M3 (Student Attendance), M4 (Student Voucher, Pay, Receipts), M5 (Progress, Notice Board, Profile, Support, FAQ), M6 (Teacher Batches, Students, Marks, Attendance, Salary, Profile edit), M7 (PDF download/share, splash config), Teacher app-login endpoints & Admin Web card, Audit Log 180-day TTL cleanup, Tickets (backend, Admin Web, and Mobile screens + Placements), and Courses import + Fees inside Student form + Overdue filter + Demo seed.
- **Next:** Deploy API (Render) + Admin Web (Vercel) with HTTPS, then M8 (EAS Build Android APK).