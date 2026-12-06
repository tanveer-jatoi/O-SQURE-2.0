# Osqure Mobile App: Spec (Expo, Android first)

Read together with `AGENTS.md` and `BACKEND-BLUEPRINT.md`. Visual reference: `reference/old-student-app-home.jpg` (the current school app). **Keep its layout and feel, but only build what the new backend really has.** Roles in the app: **student** and **teacher**. Admin never uses the app. There is no parent role.

## 1. Look and feel (match the reference image)

- **Header:** deep navy block with big rounded bottom corners (radius about 40). Top-left the Osqure logo in white (icon + "Osqure", small "For Education"). Top-right a round translucent button with a bell icon (opens Notice Board). Below: round avatar with a green "online" dot (initials in v1, no photos), the person's name in large white text, and `ID: OSQ-0001` (roll number) or `ID: OSQ-T-001` (employee ID) under it.
- **Body:** very light powder-blue background. A **3-column grid of white rounded tiles** (radius 24, soft shadow). Each tile has a circular pale tint behind a line icon and a bold label. Icon tints cycle through powder blue, lavender and peach.
- **Bottom bar:** two soft grey rounded segments left and right with a **large round navy QR button in the middle** overlapping the bar. Left: Home, Progress. Right: Notification, Profile.
- **Colours:** navy `#2d3473` (header, QR button), brand blue `#1f4fd8` (actions, active tab), powder `#dbe7ff`, lavender `#ebe7f8`, peach `#ffe6d6` / `#e8805a` (alerts, "Due"), text `#14213d` / `#4a5370`, success `#15803d`, error `#ef4444`. Font Inter (`@expo-google-fonts/inter`). Icons from `@expo/vector-icons`.
- Every screen has a loading skeleton, an empty state, an error state with Retry, and pull-to-refresh. Respect the safe areas. Works from 360 px wide phones. Text must stay readable in large font settings.

## 2. Student app

**Bottom tabs:** Home, Progress (marks), [QR], Notification (notices), Profile.

**Home tiles in v1 (config array in `src/config/tiles.js`, each with `enabled`):**

| Tile | Enabled | Screen |
|---|---|---|
| Notice Board | yes | list of announcements (title, date, priority, message) |
| Voucher | yes | fee vouchers, balance, pay, receipts |
| Attendance | yes | month calendar and summary |
| Support | yes | static school contact info (phone, WhatsApp, address) from `src/config/school.js` |
| FAQ | yes | static list of questions and answers in `src/config/faq.js` |
| Feedback, Query, Requests, Suggestion, Complain, Placements | **no (hidden)** | not in the backend; keep them in the array with `enabled: false` so they can be switched on later without redesign |

**Screens**
1. **Login:** Roll number and Password, "Log in" button, show/hide password, neutral error text, lockout message. Sends `POST /auth/login { identifier, password, client: "app" }`. No "Create account". "Forgot password? Ask the office to reset it" text (admin resets it).
2. **Set new password:** shown when the API returns `MUST_CHANGE_PASSWORD` (first login or after reset). Calls `POST /auth/change-password`. Same password policy as the backend.
3. **Home:** header and tiles, plus a "Today" card: today's attendance status (Present / Late / Absent / Not marked) and total fee due (peach chip if more than 0). Data from `GET /me/home`.
4. **My QR** (center button, opens as a bottom sheet): big QR of the roll number only, name and roll number, text "Show this QR to the scanner at reception". It is the same permanent QR as the printed card. Works offline (generated on the phone).
5. **Attendance:** month picker, a simple custom month grid (Present blue, Late blue with a peach dot, Absent red, Off/Leave grey), and a summary card (present, late, absent, percentage). `GET /me/attendance?month=YYYY-MM`.
6. **Voucher:** tabs Vouchers and Receipts. Voucher card: month, total, paid, balance, status chip, due date. Voucher detail shows lines, discount, fine, and payments. **Pay** form: amount (max = balance), method (Cash / Bank / JazzCash / Easypaisa), transaction ID. `POST /me/payments` creates a `pending` payment, and the card then shows "Waiting for approval". Receipts list with a "Download PDF" button (`expo-file-system` + `expo-sharing`, later step).
7. **Progress:** list of tests with obtained / total and percentage, grouped by batch, newest first. `GET /me/marks`.
8. **Notification / Notice Board:** announcements newest first, unread dot on the bell and the tab (read state stored on the phone only in v1).
9. **Profile:** name, roll number, parent name, phone, batch, course. Buttons: Change password, Log out. Read-only (students cannot edit).

## 3. Teacher app

**Bottom tabs:** Home, Marks, [QR], Notification, Profile. The QR button shows the teacher's own QR (employee ID) for the reception scanner.

**Home tiles:** My Batches, My Students, Marks, My Attendance, My Salary, Notice Board.

**Screens**
1. **My Batches:** assigned batches (name, course, days, time, room, student count). `GET /teacher/batches`.
2. **My Students:** choose a batch, then its students (roll no, name, parent name, phone, this month's attendance). Only students of the teacher's own batches. `GET /teacher/batches/:id/students`.
3. **Marks:** choose a batch, then "Add marks": title (for example Monthly Test), total marks (default 100), date, one number input per student (0 to total, validated live), Save all. Below: earlier tests, and the teacher can edit entries they entered. `POST /teacher/batches/:id/marks`, `PATCH /teacher/marks/:id`, `GET /teacher/batches/:id/marks`. The teacher cannot delete marks.
4. **My Attendance:** same month grid as the student, for the teacher. `GET /me/attendance?month=`.
5. **My Salary:** month picker and the calculated salary card (working days, late days, absent days, deducted days, gross, deduction, net). `GET /me/salary?month=`.
6. **Notice Board** and **Profile** (name, employee ID, email read-only, phone and address editable via `PATCH /teacher/profile`, Change password, Log out).
7. A teacher can never see fees, other teachers, other batches or students outside their batches.

## 4. API the app uses

All under `API_URL` (`EXPO_PUBLIC_API_URL`), `Authorization: Bearer <access token>`.

| Need | Endpoint | Status |
|---|---|---|
| Login, refresh, logout, change password | `POST /auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/change-password` (all with `client: "app"`) | from app-backend prompt |
| Profile + home data | `GET /me`, **`GET /me/home`** | `/me/home` is **new** |
| Attendance | `GET /me/attendance?month=` | from app-backend prompt |
| Fees | `GET /me/vouchers`, `/me/receipts`, `POST /me/payments`, PDFs | from app-backend prompt |
| Notices | `GET /me/announcements` | from app-backend prompt |
| Student marks | **`GET /me/marks`** | **new** |
| Teacher | `/teacher/batches`, `/teacher/batches/:id/students`, `/teacher/batches/:id/marks`, `POST /teacher/batches/:id/marks`, `PATCH /teacher/marks/:id`, `PATCH /teacher/profile`, `GET /me/salary` | from teacher prompt |

`GET /me/home` returns, for a student: name, rollNo, batch name, today's attendance status, total fee due, unread-notice count (latest announcement date). For a teacher: name, employeeId, today's check-in time, number of batches. If an endpoint is missing, **list it and stop**; do not invent data on the phone.

Refresh flow: on a 401, call `/auth/refresh` once with the stored refresh token, retry the request, and if refresh fails clear the session and show Login. On `MUST_CHANGE_PASSWORD` go to the Set new password screen.

## 5. Security rules for the app

- Tokens only in `expo-secure-store`. Never in AsyncStorage, logs, screenshots or error messages.
- No secrets in the app. `EXPO_PUBLIC_*` variables are visible to anyone, so only the API URL goes there.
- HTTPS only in production builds (Android blocks plain HTTP in release builds). Plain `http://<laptop-ip>:4000` is allowed only while testing in Expo Go.
- Log out clears the secure store and the query cache. Never show raw server error text, only friendly messages.
- Server decides everything: the app never trusts its own role or ids. Amounts are validated by the server.
- Do not display other people's data; every list comes from `/me` or `/teacher` endpoints.

## 6. Tech and structure

- Expo SDK 58 (already created in `apps/mobile`), React Navigation (bottom tabs + native stack), TanStack Query, `expo-secure-store`, `expo-linear-gradient`, `expo-font` + `@expo-google-fonts/inter`, `react-native-svg`, `react-native-qrcode-svg`, `@expo/vector-icons`. Later: `expo-file-system`, `expo-sharing`. Install Expo-managed packages with `npx expo install`, others with `npm i`.
- Structure: `src/api` (client with refresh), `src/auth` (session context and secure storage), `src/navigation`, `src/screens/student`, `src/screens/teacher`, `src/components`, `src/theme`, `src/config` (`tiles.js`, `school.js`, `faq.js`).
- If the monorepo causes duplicate React or version errors, run `npx expo install --check` inside `apps/mobile` and fix to the versions Expo asks for. Do not delete the root workspace setup.
- `app.json`: name `Osqure`, slug `osqure`, scheme `osqure`, `android.package` `com.osqure.app` (decide now; it cannot be changed after a Play Store upload), icon and splash from `reference/favicon.svg` (export a 1024×1024 PNG), `extra.eas.projectId` filled by `eas init`.

## 7. Build order (one step at a time, stop after each)

| Step | What | Done when |
|---|---|---|
| M0 | Check which endpoints from section 4 exist and list the missing ones (do not build them). Set up `app.json`, `.env`, theme, fonts, folder structure, navigation skeleton | app opens in Expo Go with the empty tabs |
| M1 | API client, session, secure storage, Login, Set new password, logout | a student logs in with roll number and temp password and is forced to set a new password |
| M2 | Home (student and teacher variants), header, tiles, `GET /me/home`, My QR sheet | Home matches the reference image in the new colours |
| M3 | Student: Attendance | month grid and summary match the web |
| M4 | Student: Voucher, Pay, Receipts | a payment shows as pending in the admin web |
| M5 | Student: Progress (marks), Notice Board / Notification, Profile, Support, FAQ | |
| M6 | Teacher screens (batches, students, marks entry, my attendance, salary) | marks entered in the app appear in the admin web |
| M7 | PDF download, polish, error states, icon and splash | |
| M8 | Android APK with EAS Build (needs the backend online with HTTPS) | APK installs on a real phone |

## 8. Definition of done (every step)

The step runs in Expo Go without red screens, handles loading, empty and error states, never stores tokens outside secure storage, matches the reference layout, and you wrote a short teacher-style summary and listed any decision that is not in the docs. Then **stop and wait for "next"**.

## 9. Not in the app v1

Feedback, Query, Requests, Suggestion, Complain, Placements, chat, push notifications, leave requests, assignments, timetable, photo upload, parent login, iPhone release, Google Play release.
