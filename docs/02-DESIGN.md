# Osqure Admin: Design Spec

**Source of truth for the look:** `reference/admin-dashboard-prototype.html`. Open it in a browser and match it. This file explains the rules behind it. The prototype loads Tailwind from a CDN **only because it is a mock-up**. The real app must use local Tailwind (see `01-BLUEPRINT.md`, section 3) with `reference/tailwind.config.js`.

Open the prototype with `#login` at the end of the URL to see the login page. Without it you see the dashboard.

## 1. Feel

Calm, clean, school-friendly. Powder blue and soft lavender surfaces, a confident blue for actions, and only a **small touch of warm sunset peach** for warnings and highlights. Lots of white cards, soft shadows, rounded corners. English only.

## 2. Colour tokens

All tokens already exist in `reference/tailwind.config.js`. Use token names (`bg-primary-container`, `text-on-surface`), never random hex values in components.

| Role | Token | Hex |
|---|---|---|
| Page background | `surface` / `background` | `#eef4fb` (plus a soft gradient, see below) |
| Cards | `surface-container-lowest` | `#ffffff` |
| Light panels / inputs | `surface-container-low` | `#eaf2fc` |
| Panels | `surface-container` | `#e3ecf9` |
| Hover / lavender | `surface-container-high` | `#ebe7f8` |
| Lavender strong | `surface-container-highest`, `surface-variant` | `#ddd7f3` |
| **Brand blue (buttons, active menu, Present)** | `primary-container` | `#1f4fd8` |
| Deep blue | `primary` | `#0037b1` |
| Powder blue chip | `primary-fixed` | `#dbe7ff` |
| **Peach accent** | `tertiary-fixed` / `tertiary-container` | `#ffe6d6` / `#e8805a` |
| Peach text | `on-tertiary-fixed-variant` | `#8a4223` |
| Text | `on-surface` / `on-surface-variant` | `#14213d` / `#4a5370` |
| Borders | `outline-variant` | `#cdd5ea` |
| Error | `error` | `#ba1a1a` |
| Success | `secondary` | `#006e2d` |

Page background gradient (apply on `body`, fixed): `linear-gradient(160deg, #e6f0fc 0%, #eeeafa 55%, #ffeee3 100%)`. `main` is transparent. Sidebar is white at 82% opacity with a backdrop blur.

Attendance colours: **Present = `#1f4fd8`**, **Absent = red `#ef4444`**, **Off day / Leave = grey**. "Late" is shown as a small peach tag on a Present item.

## 3. Typography

Font: **Inter** (installed locally, weights 400, 500, 600, 700). Sizes are defined as Tailwind font-size tokens in the config: `display-lg` 36/44 bold (big numbers), `headline-lg` 24/32, `headline-md` 20/28, `headline-sm` 16/24, `body-lg` 16, `body-md` 14, `body-sm` 12, `label-lg` 14 medium, `label-md` 12 medium, `label-sm` 11 semibold uppercase with wide tracking. Numbers in cards use `tabular-nums`.

Icons: **Material Symbols Outlined**, installed locally via the `material-symbols` npm package. Use `<span class="material-symbols-outlined">icon_name</span>`.

## 4. Layout

- **Sidebar**: fixed left, 256 px wide (`w-64`), white, logo at the top (icon + word "Osqure"), nav list, "Log out" at the bottom. Below `lg` it becomes a slide-in drawer with a dark backdrop and a hamburger button in the header.
- **Header**: fixed, 64 px high, translucent white with blur. Left: hamburger (mobile) and page title. Right: user avatar/name menu.
- **Content**: max width 1440 px, centred, `px-6 py-6`, grid gap 24 px.
- Active nav item: `bg-primary-container`, white text, `rounded-lg`, semibold. Inactive: `on-surface-variant`, hover `surface-container-high`.
- Safe-area padding on phones: `env(safe-area-inset-*)`.

### Sidebar items in v1 (in this order, only if the user has the permission)

Dashboard, Students, Teachers, Batches, Attendance, Fees, Salary, Announcements, Audit Logs, Settings, then Log out.
Add a **Users** item (permission `settings`) for the Add User / "Can access" form.
**Hidden in v1:** Timetable, Leave Requests, Reports.

## 5. Components

- **Card**: white, `rounded-2xl`, `p-6`, `shadow-sm`, `hover:shadow-md`.
- **Stat card**: label (`label-md`, muted) and icon on top, big value (`display-lg`), small status chip under it.
- **Chip/badge**: `rounded-full`, `px-2.5 py-1`, `label-md`. Success = soft green, awaiting = peach, info = powder blue.
- **Primary button**: `bg-primary-container text-white rounded-lg px-4 py-2.5 font-medium hover:opacity-90`. **Peach button** (secondary emphasis, e.g. "Send reset link"): `#e8805a` background, white text. **Ghost button**: transparent, hover `surface-container-high`.
- **Inputs**: white, `rounded-lg`, 1 px `outline-variant` border, 14–16 px padding, focus ring `primary-container` at 15% opacity and a `primary-container` border. Error text in `error`, 13 px.
- **Tables**: white card, sticky header row in `surface-container-low`, row hover `surface-container-low`, 14 px text, pagination at the bottom, search box on top.
- **Modal**: centred, `rounded-2xl`, white, dark translucent backdrop, close icon top right, Esc closes.
- **Toast**: small dark bar bottom centre, auto hides after 3.5 s.
- **Empty state**: icon + one line + the main action button.
- **Loading**: skeleton blocks (`surface-container` pulsing), never a blank page.

## 6. Login page (Facebook-style, simple)

Full-screen background gradient `linear-gradient(150deg, #dcebfb 0%, #e9e4f8 55%, #ffe9db 100%)`.

- **Desktop**: two columns, centred. **Left**: the full Osqure logo (`reference/osqure-logo.svg`, about 380 px wide) and one line below it: "Manage students, attendance and fees, all in one place." **Right**: a white card (max 400 px, `rounded-2xl`, soft blue shadow) with: Email input, Password input, a large blue **Log in** button, a centred **Forgot password?** link, a divider, and a small grey note "Admin access only."
- **Mobile**: one column, logo on top, card below.
- **No "Create account"** button.
- **Forgot password** swaps the card content: title "Reset your password", short text ("we will send a reset link valid for 15 minutes"), Email input, peach **Send reset link** button, and a "Back to login" link. After submit, show "If this email exists, a reset link has been sent."
- **Reset password page** (`/reset-password?token=`): new password + confirm, blue button, then redirect to login with a toast.
- Wrong login shows one neutral error. A locked account shows "Too many attempts. Try again in 15 minutes."

## 7. Logo

`reference/osqure-logo.svg` (full logo: rounded blue square with graduation cap + "Osqure / FOR EDUCATION"). Copy it to `public/`. Use the **full logo on the login page**. In the sidebar use only the **icon part** (the rounded square, about 36 px) plus the word "Osqure". Use the icon as the favicon. The product name is **Osqure** everywhere (not "O-Square").

## 8. Dashboard (matches the prototype)

Greeting by time of day ("Good morning, <first name>") and today's date in Karachi time, top right. Page label "Osqure Overview".

1. **Four stat cards**: Today's Collection (Rs. + % vs yesterday), Pending Approvals (count, "Awaiting verification", peach chip), Today's Attendance (e.g. 742 of 880 with a blue progress bar), Overdue Fees (Rs. amount and "42 students overdue").
2. **7-Day Collection** bar chart (Recharts): title, subtitle "Daily tuition & fee receipts (PKR)", total and % change this week, bars Mon to Today.
3. **Pending Payment Approvals** list (5 rows): avatar initials, student name, voucher number, amount, method, **Review** button, plus a "View all" link. Review opens a modal with details, transaction ID, and Approve / Reject (reject asks for a reason).
4. **Quick Actions**: Add Student, Generate Vouchers, Create Announcement.
5. **Recent Activity** list: icon, text, time (e.g. "Teacher A checked in 8:52 AM").
6. **This Week's Attendance**: two blocks, **Students** and **Teachers**, each a week strip (7 days, today last) with Present (blue) and Absent (red) counts per day, "Off" in grey, a percentage per day, and totals ("Present 4,757 · Absent 523"). Legend: Present / Absent.

Data comes from `GET /dashboard/summary` and refreshes every 30 s.

## 9. Page specs (v1)

**Students**: table (roll no, name, parent name, phone, batch(es), status), search, status filter, **Add Student** button.
Add/Edit Student form: Full name, **Parent name**, Phone, Email (optional), Date of birth, Gender, Address, Course and Batch, Discount (type, value, reason), Status. The **Roll number is auto-filled** from the next number in the series and can be edited only when importing or by an owner. Student profile shows details, enrollments, attendance summary, vouchers, receipts, and a **Print QR card** button.

**QR card** (print page, CR80 85.6 × 54 mm, `@media print` clean): Osqure logo small, student name, roll number, and the QR code generated in the browser (`qrcode` package) from the **roll number text only**. Option to print one card or a selected batch (several per A4 sheet).

**Teachers**: table (employee ID, name, phone, salary, status). Form: Name, Phone, Email (creates the login), CNIC, Joining date, Monthly salary, "Can access" checkboxes. Same QR card with the employee ID.

**Users**: list of admin and teacher logins with role, status, and an edit drawer to change role, disable, and change the **"Can access"** checkboxes (Students, Teachers, Batches, Attendance, Fees, Salary, Announcements, Audit, Settings). Student accounts have no checkboxes.

**Batches / Courses**: tables with simple forms (course name and monthly fee; batch name, course, teacher, days, time, room, capacity).

**Attendance**: date picker, tabs Students / Teachers, list with status chips, a **week view** (Mon to Sun) in the finance-app style (blue present, red absent, grey off/leave, Late tag), and a correction dialog with a required reason. A link to **Open Gate Screen**.

**Gate screen (`/gate`)**: minimal, full-height, no sidebar. A hidden-but-focused input always keeps focus so the USB scanner can type into it. After each scan show a big card for 3 seconds: **the person's name very large**, roll number, time, and a coloured status (blue "Present", peach "Late", grey "Already marked at 09:05", red "Not found / inactive"), plus a short beep. Below it, a small counter "Today: 742 scanned". It must work on a plain PC browser with a scanner that acts like a keyboard.

**Fees**: tabs Vouchers, Payments, Receipts. Vouchers table with filters (month, status, batch), **Generate Vouchers** button. Record Payment modal (amount, method, transaction ID). Payments tab shows pending items with Approve/Reject. PDF buttons for voucher and receipt.

**Salary**: month picker, table per teacher: working days, late days, absent days, deducted days, gross, deduction, net, **Mark as paid**.

**Announcements**: list and the **Create New Announcement** modal exactly like the prototype (title, target audience pills All Users / Students Only / Teachers / Specific Batches, category pills, markdown message with a small toolbar).

**Audit Logs**: read-only table (time, actor, action, entity), filter by actor and date.

**Settings**: due day, late fine, official check-in time, grace minutes, off days, roll-number prefix and **start of the new roll-number series**, absent cut-off time.

## 10. Behaviour rules

- English text only. Dates like `Thursday, 3 December 2026`. Money as `Rs. 12,500` (thousands separators), large totals may use `Rs. 3.2 lakh`.
- Every list: loading skeleton, empty state, error message with Retry.
- Forms: validate with Zod, inline errors, disable the submit button while saving, toast on success.
- Destructive actions ask for confirmation.
- Auto-refresh every 30 s on the dashboard, attendance, and approvals; pause when the tab is hidden.
- Keyboard accessible, visible focus ring, text contrast at least WCAG AA.
- Responsive: works from 360 px phones to wide desktops. Tables scroll horizontally inside their own container, never the whole page.
- No external requests at runtime (no CDN fonts, icons, scripts, or images).
