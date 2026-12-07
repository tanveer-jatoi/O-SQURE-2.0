# Osqure Mobile App: Spec v2 (Expo, Android first)

Read together with `AGENTS.md` and `BACKEND-BLUEPRINT.md`. Visual reference: `reference/old-student-app-home.jpg` (the current school app). **The new app must offer every module of the old student app, in the same layout.** Roles in the app: **student, teacher and admin**. There is no parent role.

## 1. Look and feel (match the reference image)

- **Header:** deep navy block with big rounded bottom corners (radius about 40). Top-left the Osqure logo in white (icon + "Osqure", small "For Education"). Top-right a round translucent button (bell, opens Notice Board). Below: round avatar with a green "online" dot (initials in v1, no photos), the name in large white text and the ID under it (`ID: OSQ-0001`, `ID: OSQ-T-001`, or the admin's email).
- **Body:** very light powder-blue background. A **3-column grid of white rounded tiles** (radius 24, soft shadow), each with a circular pale tint behind a line icon and a bold label. Tints cycle through powder blue, lavender and peach. Small badges on tiles (count, "New", "Due").
- **Bottom bar:** two soft grey rounded segments with a **large round navy QR button in the middle** overlapping the bar (student and teacher only).
- **Colours:** navy `#2d3473`, brand blue `#1f4fd8`, powder `#dbe7ff`, lavender `#ebe7f8`, peach `#ffe6d6` / `#e8805a`, text `#14213d` / `#4a5370`, success `#15803d`, error `#ef4444`. Font Inter. Icons from `@expo/vector-icons`.
- Every screen: loading skeleton, empty state, error state with Retry, pull-to-refresh, safe areas, works from 360 px wide phones.

## 2. Student app (ALL tiles enabled)

**Bottom tabs:** Home, Progress (marks), [QR], Notification (notices), Profile.

**Home tiles, in this order (same as the old app), configured in `src/config/tiles.js`:**

| Tile | Screen |
|---|---|
| Notice Board | announcements, newest first (title, date, priority, message) |
| Voucher | vouchers, balance, Pay form, Receipts tab |
| Attendance | month calendar and summary |
| Feedback | tickets of type `feedback` (optional 1 to 5 rating plus a comment) |
| Query | tickets of type `query` (a question to the office) |
| Requests | tickets of type `request` with a category (Freeze admission, Certificate, Batch change, Fee extension, Other) |
| Suggestion | tickets of type `suggestion` |
| Complain | tickets of type `complaint` |
| Placements | announcements filtered by category `placement` (job and career opportunities posted by the admin) |
| Support | school contact card (phone, WhatsApp, address from `src/config/school.js`) plus tickets of type `support` |
| FAQ | static questions and answers in `src/config/faq.js` |

**Screens**
1. **Login:** one box "Roll number, employee ID or email" and Password, Log in. `POST /auth/login { identifier, password, client: "app" }`. Neutral error, lockout message, show/hide password. No "Create account". Text: "Forgot your password? Ask the office to reset it."
2. **Set new password:** shown on `MUST_CHANGE_PASSWORD`. `POST /auth/change-password`.
3. **Home:** header, tiles, and a "Today" card: today's attendance status and total fee due (peach chip when more than 0). Data from `GET /me/home`. A small dot on tiles that have news (new notices, replied tickets).
4. **My QR** (center button, bottom sheet): big QR of the roll number only, name and ID, "Show this QR to the scanner at reception". Generated on the phone, works offline. Same QR as the printed card.
5. **Attendance:** month picker, custom month grid (Present blue, Late blue with a peach dot, Absent red, Off/Leave grey), summary (present, late, absent, percentage). `GET /me/attendance?month=`.
6. **Voucher:** tabs Vouchers and Receipts. Voucher card: month, total, paid, balance, status chip, due date. Detail shows lines, discount, fine, payments. **Pay** form: amount (max = balance), method (Cash / Bank / JazzCash / Easypaisa), transaction ID, `POST /me/payments` creates a `pending` payment ("Waiting for approval"). Receipts with "Download PDF" (`expo-file-system` + `expo-sharing`, later step).
7. **Progress:** tests with obtained / total and percentage, grouped by batch, newest first. `GET /me/marks`.
8. **Notification / Notice Board / Placements:** announcements; unread state stored on the phone.
9. **Tickets screens (Feedback, Query, Requests, Suggestion, Complain, Support):** one shared set of components. List of my tickets of that type (status chip, date, unread dot when the office replied), a "+ New" button and a form (subject up to 100 characters, message up to 1000, category for Requests, rating for Feedback). Ticket detail shows the conversation (my messages and office replies) and a reply box while the ticket is not closed. Status chips: Open (peach), In progress (blue), Resolved (green), Closed (grey). No attachments. A student can create at most 5 tickets per day.
10. **Profile:** name, roll number, parent name, phone, batch, course (read-only), Change password, Log out.

## 3. Teacher app

**Tabs:** Home, Marks, [QR], Notification, Profile. QR shows the teacher's employee ID.
**Home tiles:** My Batches, My Students, Marks, My Attendance, My Salary, Notice Board.
1. **My Batches** (`GET /teacher/batches`), 2. **My Students** per batch (`GET /teacher/batches/:id/students`), 3. **Marks**: add a test (title, total default 100, date, one input per student) and edit own entries, no delete (`POST /teacher/batches/:id/marks`, `PATCH /teacher/marks/:id`, `GET /teacher/batches/:id/marks`), 4. **My Attendance** (`GET /me/attendance?month=`), 5. **My Salary** (`GET /me/salary?month=`), 6. **Notice Board**, 7. **Profile** (phone and address editable via `PATCH /teacher/profile`, Change password, Log out).
A teacher never sees fees, other teachers, other batches or students outside their batches.

## 4. Admin app (same permissions as the Admin Web)

Admin logs in with email and password using `client: "app"`. The login response includes `permissions[]` (same list as the web: `students, teachers, batches, attendance, fees, salary, announcements, tickets, audit, settings`; the owner admin has `"*"`). **Every admin screen and tile is shown only if the permission allows it, and the server enforces it again.**

**Tabs:** Home, Approvals, Tickets, Profile (no QR button).
**Home:** header (name and email), the four dashboard cards from `GET /dashboard/summary` (today's collection, pending approvals, today's attendance, overdue fees), then tiles for the sections the admin may open. Refresh every 30 seconds while the app is open.

**Build in two stages:**
- **Stage A:** Home with the four cards, **Pending Approvals** (list, details, Approve or Reject with a reason), **Tickets inbox** (filter, read, reply, change status), **Announcements** (list and create), Profile and Change password.
- **Stage B:** **Students** (search, profile, attendance summary, vouchers; "Create app login" and "Reset app password" with the temporary password shown once), **Attendance** (today's list, week view, correction with a reason), **Fees** (vouchers, record payment), **Teachers** (list, profile), **Salary**.

**Admin app security (stricter than the others):**
- Ask for the phone's biometric or screen lock each time the app opens or comes back after 2 minutes (`expo-local-authentication`), and sign out automatically after 15 minutes of inactivity.
- When admin MFA exists on the backend, the app must support the 6-digit code step too.
- No export or download of lists, no CNIC, and no screenshots of sensitive screens where the platform allows blocking them.
- Admin accounts can be disabled instantly from the Admin Web (revoke all refresh tokens).

## 5. API the app uses

All under `API_URL`, `Authorization: Bearer <access token>`.

| Need | Endpoints | Status |
|---|---|---|
| Auth | `POST /auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/change-password` (all with `client: "app"`; admin allowed on app) | extend for admin |
| Profile and home | `GET /me`, `GET /me/home` | exists / check |
| Student data | `GET /me/attendance`, `/me/vouchers`, `/me/receipts`, `/me/announcements?category=`, `/me/marks`, PDFs, `POST /me/payments` | exists / check |
| Student tickets | `GET /me/tickets?type=`, `POST /me/tickets`, `GET /me/tickets/:id`, `POST /me/tickets/:id/replies` | **new** |
| Teacher | `/teacher/*`, `GET /me/salary` | exists |
| Admin (app) | the same admin endpoints the web uses (`/dashboard/summary`, `/fees/payments`, `/fees/payments/:id/approve`, `/reject`, `/students`, `/attendance`, `/announcements`), plus `GET /tickets`, `GET /tickets/:id`, `POST /tickets/:id/replies`, `PATCH /tickets/:id` | tickets **new** |

**Tickets:** collection `tickets { type (feedback | query | request | suggestion | complaint | support), studentId, subject, message, category, rating, status (open | in_progress | resolved | closed), studentUnread, replies [{ byUserId, role, message, at }], createdAt, updatedAt }`. Indexes on (studentId, type, createdAt) and (status, createdAt). Rate limit 5 new tickets per student per day. Audit-log status changes and admin replies, not ticket creation. The admin web gets a **Tickets** page (permission `tickets`).

If an endpoint is missing, **list it and stop**; never invent data on the phone.
Refresh flow: on a 401 call `/auth/refresh` once, retry, and if it fails clear the session and show Login. On `MUST_CHANGE_PASSWORD` show Set new password.

## 6. Security rules for the app

- Tokens only in `expo-secure-store`. Never in AsyncStorage, logs or error messages.
- No secrets in the app; `EXPO_PUBLIC_*` values are visible, so only the API URL goes there.
- HTTPS only in production builds. Plain `http://<laptop-ip>:4000` is allowed only while testing in Expo Go.
- Log out clears secure storage and the query cache. Show only friendly error messages.
- The server decides everything. Lists come only from `/me`, `/teacher` and admin endpoints with permission checks. A student can only see their own tickets.

## 7. Tech and structure

Expo SDK 58 in `apps/mobile` (`app.json`: name Osqure, slug osqure, package `com.osqure.app`, do not change). React Navigation (bottom tabs + native stack), TanStack Query, `expo-secure-store`, `expo-linear-gradient`, `expo-font` + `@expo-google-fonts/inter`, `react-native-svg`, `react-native-qrcode-svg`, `@expo/vector-icons`; later `expo-file-system`, `expo-sharing`, `expo-local-authentication`. Install Expo packages with `npx expo install`. Structure: `src/api`, `src/auth`, `src/navigation`, `src/screens/{student,teacher,admin,tickets}`, `src/components`, `src/theme`, `src/config` (`tiles.js`, `school.js`, `faq.js`). If the monorepo causes version errors run `npx expo install --check` in `apps/mobile`.

## 8. Build order (one step at a time, stop after each)

| Step | What | Done when |
|---|---|---|
| M0 to M3 | **Done:** setup, Login and Set new password, Home and My QR, Attendance | |
| M4 | Student: Voucher, Pay, Receipts | a payment shows as pending in the admin web |
| M5 | Student: Progress (marks), Notice Board and Notification, Placements, Profile, Support contact card, FAQ | all non-ticket tiles work |
| M6 | **Tickets:** backend (collection, student and admin routes), Admin Web "Tickets" page, app screens for Feedback, Query, Requests, Suggestion, Complain and Support | a student ticket appears in the admin web and the admin reply appears in the app |
| M7 | Teacher screens | marks entered in the app appear in the admin web |
| M8 | Admin app: Stage A, then Stage B | admin approves a payment from the phone |
| M9 | PDF download, polish, icon and splash | |
| M10 | Android APK with EAS Build (backend online with HTTPS first) | APK installs on a real phone |

Recommended: finish the **security hardening** step (Argon2id with pepper, admin MFA) before M8.

## 9. Definition of done (every step)

Runs in Expo Go without red screens, handles loading, empty and error states, stores tokens only in secure storage, matches the reference layout, updates the "Mobile app progress" section in `AGENTS.md`, includes a short teacher-style summary and any undocumented decisions. Then **stop and wait for "next"**.

## 10. Not in the app

Chat, push notifications, leave requests, assignments, timetable, photo and file upload, parent login, iPhone release, Google Play release.