# Osqure MongoDB Backup & Restore Guide

Atlas free tier (M0) does not provide automated point-in-time backups. Run a weekly `mongodump` from a trusted machine or scheduled job and store the archive **outside** the application server.

## 1. Weekly Backup (`mongodump`)

```bash
# Replace <USER>, <PASSWORD>, <CLUSTER>, and <DB_NAME> (osquare_prod)
mongodump \
  --uri="mongodb+srv://<USER>:<PASSWORD>@<CLUSTER>/osquare_prod" \
  --archive="osquare_prod_$(date +%F).gz" \
  --gzip
```

On Windows PowerShell:

```powershell
$stamp = Get-Date -Format "yyyy-MM-dd"
mongodump --uri="mongodb+srv://<USER>:<PASSWORD>@<CLUSTER>/osquare_prod" --archive="osquare_prod_$stamp.gz" --gzip
```

Move the resulting `.gz` archive to encrypted off-server storage (e.g. Backblaze B2, S3, or an encrypted external drive).

## 2. Test Restore (`mongorestore`)

Always verify backups periodically by restoring into a **staging** database (`osquare_staging`), never directly over production:

```bash
mongorestore \
  --uri="mongodb+srv://<USER>:<PASSWORD>@<CLUSTER>/osquare_staging" \
  --archive="osquare_prod_2026-12-03.gz" \
  --gzip \
  --drop
```
