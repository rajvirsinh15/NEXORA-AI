# Nexora AI · private deployment rehearsal

This source bundle includes the Docker preview and the later admin login address change. It cannot include unsent changes from your Windows installation. It creates a separate site and database. No production accounts, credentials, model artifacts or uploads are included. The example CSV in docs is synthetic. Keep this copy separate from the working project.

## Start on Windows

Install Docker Desktop with Linux containers and Compose v2, plus Node 22. Start Docker Desktop. Allow several GB for images and build dependencies. Extract into a fresh folder and open PowerShell there.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Configure-Preview.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Start-Preview.ps1
docker compose ps
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Create-Preview-Admin.ps1
```

The first command creates random database secrets and a signing key and prompts for the sender Gmail and app password locally. Keep .env private and backed up. Configuration saves credentials without verifying delivery. For local-only answers leave GROQ_API_KEY blank. To test the optional external service set that field privately in .env and rerun Start-Preview.ps1. Any external service is subject to its own quotas or charges. No paid resources are provisioned.

Open http://localhost:8080/register and http://127.0.0.1:8080/admin/login. The existing app at port 3000 stays separate. Admin setup creates a single local administrator. The database schema loads on the first empty volume only. Never remove production volumes to reinitialize them.

## Verify before sharing

1. Run docker compose exec api node --test services/nexoraAnswers.test.js services/reportSummary.test.js utils/challenges.test.js and docker compose exec api /opt/ml/bin/python -B -m unittest discover. For failures inspect docker compose logs --tail=60 api web gateway locally and redact any private details before sharing.
2. Register two test users you control in separate browser profiles. Check actual OTP delivery, wrong codes, expiry, sign-in, recovery and logout. Confirm user B cannot access user A's data, chat, model or PDF. Check that suspended users lose access and ordinary users cannot open admin tools.
3. Upload docs/sales-review.csv. Verify 122 rows, two duplicates and three blanks. Remove duplicates and use median fill. Check 120 rows, revenue 1,095,086, a chart, regression training, prediction, PDF download and chat. Test Groq only with explicit consent.
4. Restart with docker compose down and docker compose up -d. Verify the dataset, saved model and account survived. Never use down -v for data you need. Rehearse restoring a backup of MySQL, datasets, models and secrets in an isolated environment.
5. Stop the preview with docker compose down. The named volumes remain.

## Review and release decision

Hold public access. This is a local-only rehearsal, bound to 127.0.0.1:8080. Do not expose it through port forwarding or a public tunnel. A Docker build, Windows scripts, dependency audit and end-to-end tests remain unverified here. Source syntax and unit tests do not establish production readiness.

The rehearsal uses Nginx with same-origin /api, Next.js production build, Express, Python and MySQL 8.4. It restricts uploads to CSV up to 5 MB and 20,000 rows by 60 columns. JSON, DOCX, Google OAuth and cloud chat by default are outside this preview. Random file names reduce collisions. Upload and model volumes are separate. A gateway rate limit, single concurrent training request and two-minute ML subprocess timeout reduce resource use. The preview does not isolate all expensive operations.

Before public use address the following.

- Establish a verified free host with persistent disks, sufficient memory and allowed SMTP delivery. A free Linux VM may work if it is actually available under the account's free quota. Budget for disk, bandwidth, backups and email. No provider entitlement or long-term zero price has been verified.
- Use a trusted HTTPS domain, correctly configured reverse proxy and firewall. Keep MySQL and the API private. Restrict administration and add MFA. Review trust proxy and client IP rate limits for the actual deployment.
- Replace browser-stored sessions with secure HTTP-only cookies and CSRF protection, implement user session revocation on logout and password changes, and add durable OTP and abuse controls. Current user JWTs last seven days. OTPs and administrator sessions are process-local. Use fresh secrets. Rotate previously disclosed passwords.
- Enforce per-account storage and compute quotas, isolate ML jobs with bounded workers, cap cloud API usage and verify disk cleanup on deletion. Review error responses and logs for private data. Run dependency and production build checks before releasing.
- Publish privacy, retention, deletion and AI data-sharing terms. Establish alerts, backups and restore tests. Registration currently accepts only Gmail and iCloud addresses. Decide on provider coverage and delivery capacity before opening registration more broadly.
