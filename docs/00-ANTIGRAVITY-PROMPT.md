# Prompt for Antigravity (copy everything below the line)

---

You are the lead engineer for **Osqure for Education**, a simple school management system (under 1,000 students). Build it exactly as specified in the files in `docs/`:

1. `docs/01-BLUEPRINT.md`: architecture, database, rules, API, security, build order.
2. `docs/02-DESIGN.md`: design system and page specs.
3. `docs/reference/admin-dashboard-prototype.html`: the approved visual prototype. Open it in a browser and match it. Add `#login` to the URL to see the login page.
4. `docs/reference/tailwind.config.js`: the approved Tailwind tokens. Use as is.
5. `docs/reference/osqure-logo.svg`: the logo.
6. `docs/reference/students-import-template.csv`: format for importing old students.

## Hard rules

- **Keep it simple.** Do not add features that are not in the blueprint. If you think something is missing, ask me first.
- **Tailwind must be installed locally with npm** (v3, PostCSS, `@tailwindcss/forms`, `@tailwindcss/container-queries`). **Never use `cdn.tailwindcss.com`**, Google Fonts links, or any CDN. Install Inter with `@fontsource/inter` and icons with the `material-symbols` package.
- The prototype uses a CDN only because it is a mock-up. Rebuild its look as React components with local Tailwind. Do not copy the CDN `<script>` or `<link>` tags.
- Stack: Node.js 20+, Express, MongoDB Atlas (Mongoose), Zod, Argon2id, JWT (15 min access, 7 day rotating refresh in an httpOnly cookie), Jest + Supertest for the API; React + Vite, React Router, TanStack Query, Recharts, `qrcode`, react-hook-form for the Admin Web. Use npm workspaces and CommonJS in the API.
- Roles are only `admin`, `teacher`, `student`. There is **no parent role**. "Parent name" is a text field on the student.
- Attendance QR = the person's roll number / employee ID as plain text, scanned by a USB scanner that types the code and presses Enter. No GPS, no rotating QR, no device lock.
- Old students are imported with the **same roll numbers** (import script with `--dry-run`). New students use a new number series set in Settings.
- No file uploads in v1. Email is only used for password reset.
- Money is whole PKR integers. Timezone is `Asia/Karachi`. English only. The product name is **Osqure**.
- Every route has validation, role checks, and permission checks. Audit logs are append-only.

## How to work

- Follow the **build order in section 13 of the blueprint, one step at a time**.
- For each step: write the code, write Jest/Supertest tests (backend) or run the page in the browser (frontend), run everything, and show me the results.
- **Stop after each step** and wait for me to say "next".
- Begin with **Step 0 and Step 1**: monorepo, `.env.example`, Atlas connection, `GET /health`, all Mongoose models and indexes, the counters helper, and `seedAdmin.js`. I will put my Atlas connection string in `.env` myself. Do not ask for it in chat and never commit it.
- At the end of each step, list any decision you made that is not in the docs.
