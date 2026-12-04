# Osqure for Education

School & academy management system (<1,000 students) built with Node.js, Express, MongoDB Atlas, React, Vite, and local Tailwind CSS.

## 1. Local Setup

1. Install dependencies from the workspace root:
   ```bash
   npm install
   ```
2. Copy `apps/api/.env.example` to `apps/api/.env` and fill in your MongoDB Atlas `MONGODB_URI`, strong random `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, 64-hex-char `CNIC_ENCRYPTION_KEY`, `EMAIL_API_KEY` (Resend or Brevo), and `SEED_ADMIN_*`.
3. Seed the owner admin & default settings:
   ```bash
   npm run seed:admin
   ```
4. (Optional) Import old students with existing roll numbers:
   ```bash
   npm --workspace=apps/api run import:students -- ../../docs/reference/students-import-template.csv --dry-run
   npm --workspace=apps/api run import:students -- ../../docs/reference/students-import-template.csv
   ```
5. Start API (`:4000`) and Admin Web (`:5173`):
   ```bash
   npm run dev:api
   npm --workspace=apps/admin-web run dev
   ```

## 2. Tests & Build

```bash
npm run lint
npm test
npm --workspace=apps/admin-web run build
```

## 3. Production & Security Checklist

- `NODE_ENV=production` over **HTTPS only** (required for `httpOnly; Secure; SameSite=None` refresh cookies when API and web are on different domains).
- Exact-origin `CORS_ORIGINS` allowlist; `helmet()`, `express.json({ limit: '100kb' })`, `mongoose.set('sanitizeFilter', true)`, and strict Zod validation on every route.
- Argon2id password hashing, 5-attempt / 15-minute login lockout, 15m access JWT + 7d rotating refresh token with reuse-detection family revocation.
- Teacher CNICs encrypted with AES-256-GCM (`CNIC_ENCRYPTION_KEY`); only `cnicLast4` is returned by the API.
- One dedicated MongoDB Atlas user with `readWrite` on `osquare_prod` only, tight IP allowlist, and weekly off-server `mongodump` backups (see [backup.md](apps/api/src/scripts/backup.md)).
- Zero runtime CDN requests: `@fontsource/inter` and `material-symbols` are bundled locally into `apps/admin-web/dist/`.
