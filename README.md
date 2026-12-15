# Nexora AI

Nexora is a self-hosted workspace for people who want to explore a CSV, clean it, compare charts, train a model and ask questions about the results. This repository contains the Docker edition with separate administrator sign-in. It is intended for local use and private development.

[First run](#first-run-on-windows) · [User guide](#user-guide) · [Admin guide](#administrator-guide) · [Architecture](#how-it-works) · [Testing](#testing) · [Backup and recovery](docs/Recovery.md) · [Troubleshooting](#troubleshooting)

## Which link should I use?

| Goal | Local address |
|---|---|
| Create a personal workspace | [Register](http://localhost:8080/register) |
| Open a workspace | [Sign in](http://localhost:8080/login) |
| View uploaded data | [Dashboard](http://localhost:8080/dashboard) |
| Manage Nexora | [Admin sign in](http://127.0.0.1:8080/admin/login) |

These addresses work on the computer running Docker. A GitHub repository stores the source code. It does not start or host the application. If Nexora already runs on your laptop, use the existing installation. A fresh checkout has its own database and volumes by default.

## First run on Windows

### 1. Install prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) with Linux containers, WSL 2 and Docker Compose
- [Node.js 22](https://nodejs.org/) for the local setup scripts
- [Git](https://git-scm.com/) for cloning and version control
- A sender Gmail account with two-step verification and an [App Password](https://myaccount.google.com/apppasswords) for registration and password recovery
- Optional Groq API access for language interpretation

Use the repository's **Code** menu to clone it or download and extract a ZIP. Open PowerShell in the folder containing compose.yaml. The first build needs internet access. Docker installs the backend, frontend, MySQL and Python dependencies.

```powershell
node --version
docker info --format "{{.ServerVersion}}"
docker compose version
```

### 2. Configure and start

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Configure-Preview.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Start-Preview.ps1
docker compose ps
```

Enter the sender address and the 16-character Gmail App Password in the hidden prompt. The configuration script stores settings locally. Confirm delivery by registering a test account. Wait for db to become healthy and api, web and gateway to be running.

### 3. Create the private administrator once

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Create-Preview-Admin.ps1
```

Use a Gmail or iCloud Mail address and a unique password of at least 12 characters. Administrator setup runs locally and does not send an OTP. It creates one administrator in a separate table. The admin sign-in link opens 127.0.0.1 so the browser can distinguish it from the workspace at localhost. Password manager behavior depends on browser settings.

### Everyday commands

Run from the same deployment directory each time.

| Action | Command |
|---|---|
| Start existing installation | `docker compose up -d` |
| See container status | `docker compose ps` |
| Stop without removing named volumes | `docker compose down` |
| Read recent logs locally | `docker compose logs --tail=50 api web gateway` |
| Rebuild after changing source | `docker compose up -d --build` followed by `docker compose restart gateway` |

**Keep the original .env file and Docker volumes.** Changing folders or Compose project names can select a different database. The command `docker compose down -v` removes volumes and can destroy user data.

## User guide

### Create an account

1. Select **Create an account**. Enter your name, optional company, Gmail or iCloud Mail address and a password of at least eight characters.
2. Request a six-digit code. Enter it in the same tab within ten minutes. A resend after 60 seconds replaces the old code. Five wrong attempts invalidate the request.
3. Sign in. A new account starts with an empty dashboard. Use **Forgot password** for a separate recovery code.

### Explore a sample from start to finish

Use [sales-review.csv](docs/sales-review.csv), a synthetic dataset included with the project. The Docker edition accepts CSV files up to 5 MB, 20,000 data rows and 60 columns. Use unique, nonempty column headings. JSON and DOCX uploads are disabled in this edition.

| Step | Action | What to check |
|---|---|---|
| Upload | Choose the sample from the dashboard | 122 rows, five columns |
| Understand | Inspect the quality summary | Three blank values and two duplicate rows |
| Data Preparation | Remove duplicates and fill numeric blanks with medians | 120 rows, no blanks and no duplicates in the cleaned copy |
| Analytics | Review revenue statistics | Average revenue rounds to 9,125.72 |
| Visualizations | Choose a bar chart with city, revenue and **Sum** | The three totals below |
| Ask Nexora | Ask “Which city generated the highest revenue?” | Ahmedabad leads |
| Machine Learning | Choose regression, revenue as target and the other four fields as features | Review the model comparison, evaluation split and errors |
| Reports | Select the sample and download the PDF | Verify the version label and saved model results when available |

The dashboard can show the original row count. Check the cleaned version label in analysis, chat and reports before comparing values. Review duplicate rows before removing them in real data. Two legitimate transactions can share identical values.

| City | Total revenue after cleaning |
|---|---:|
| Ahmedabad | 401,726 |
| Surat | 359,328 |
| Vadodara | 334,032 |
| **Total** | **1,095,086** |

### Ask Nexora

Try “Total revenue by city”, “Check data quality”, “Explain my model” or “Mere dataset ke according har city ka total revenue kitna hai?” Answers should stay within the current dataset, saved model or Nexora features. Review the row count, measure, filters and calculation shown alongside an answer.

Supported calculations run locally. If the user enables Groq, unmatched questions can send question text, page context, column names and the prior measure to the provider. Avoid sensitive content in those fields. The model proposes an operation and the backend validates and executes supported operations. A Local badge indicates local handling. **Test Groq** checks the external integration separately. Chat history is scoped to account, dataset and version.

### Interpret model results carefully

The Python service uses scikit-learn pipelines for regression and classification. Candidates include linear or logistic models, random forests and gradient boosting. Regression uses R² for model selection and reports MAE and RMSE. Classification uses F1 for selection. The same evaluation split is used to compare candidates, so validate on fresh data before relying on the score.

The sample was generated using units × unit price × (1 − discount percentage / 100). Some input cells were subsequently blanked for the cleaning exercise. For 10 units at 500 with a 5% discount the arithmetic value is 4,750. A model can approximate this relationship. This exercise does not establish future sales forecasting accuracy.

## Administrator guide

The admin console has its own credentials and session. The public registration form never grants admin access. A workspace role change in MySQL does not create an administrator.

- **Overview** shows user counts, uploads and reported file sizes.
- **Users** supports search, status filtering, suspension and reactivation.
- **Dashboard content** previews and publishes upload instructions and announcements. Reload a recent version and publish it to restore the text.
- **Account activity** shows the most recent 30 suspension and reactivation events.
- **Security** changes the admin password and invalidates existing admin sessions.

Admin sessions expire after 30 minutes without admin API requests or on backend restart. Sign out of both interfaces on shared computers. User password recovery applies only to workspace accounts.

## How it works

```mermaid
flowchart TD
  Browser[Browser on port 8080] --> Gateway[Nginx]
  Gateway --> Web[Next.js and React]
  Gateway --> API[Express API]
  API --> DB[(MySQL 8.4)]
  API --> Uploads[(Original and cleaned files)]
  API --> ML[Python and scikit-learn]
  ML --> Models[(Saved models)]
  API --> Chat[Local question handling]
  Chat -. Optional interpretation .-> Groq[Groq API]
  API --> Mail[Gmail SMTP for OTP]
  API --> PDF[PDFKit reports]
```

| Path | Purpose |
|---|---|
| frontend/app | Next.js routes, dashboard, dataset pages and admin screens |
| frontend/components | Sign-in, navigation, assistant and dashboard components |
| backend/server.js | Express entry point and route registration |
| backend/controllers and backend/services | Dataset processing, analytics, reports, authentication and chat |
| backend/ml/ml_engine.py | Model training, evaluation and prediction |
| backend/core/statistics | Python statistical analysis |
| backend/database/schema.sql | Initial MySQL schema for a fresh volume |
| compose.yaml and gateway.conf | Service configuration, private networking and gateway limits |
| docs | Sample CSV, interview notes, deployment notes and recovery instructions |
| tools | Encrypted local backup utility |

The gateway uses a single browser origin with the API under /api. The database, uploads and trained models live in named Docker volumes. MySQL stores user records, metadata, versions and chat history. Additional tables are initialized by admin setup or the relevant service. Rebuilding the application image does not migrate an existing database schema.

## Configuration and privacy

The root .env is generated locally. You can inspect variable names in compose.yaml. Never paste real values into GitHub, screenshots, issue reports or chat.

| Setting | Purpose |
|---|---|
| DB_SECRET, ROOT_SECRET | Generated MySQL passwords. Keep stable for existing volumes |
| JWT_SECRET | Generated workspace token signing secret |
| EMAIL_USER, EMAIL_PASS | Gmail sender and app password |
| GROQ_API_KEY | Optional external routing. Leave blank for local-only use |
| NEXORA_CHAT_MODEL | Configured in compose.yaml, currently openai/gpt-oss-20b. Provider availability can change |

To enable Groq, edit the local .env privately and apply it with the commands below. Provider quotas and billing are controlled by your provider account.

```powershell
docker compose up -d --force-recreate api
docker compose restart gateway
```

## Testing

With the containers running, execute the following from the repository root.

```powershell
docker compose exec api node --test services/nexoraAnswers.test.js services/reportSummary.test.js utils/challenges.test.js
docker compose exec api /opt/ml/bin/python -B -m unittest discover
```

The automated checks cover sample summaries, local answers, simulated Groq responses, OTP rules, ML and statistics. For a release check, use two test accounts in different browser profiles. Confirm that each can see only its own datasets, saved models, reports and chats. Test real email recovery, logout, administrator suspension, restart persistence and restoration from backup.

## Backup and version control

**GitHub protects source history only.** Keep private snapshots in a separate location. Follow [Backup and recovery](docs/Recovery.md) for data and credentials.

- Keep the repository private and enable GitHub two-factor authentication.
- Commit source, lockfiles, the sample CSV, schema and documentation. Keep .env, uploads, database dumps, trained models, logs and snapshots outside Git.
- Use a separate branch for changes. Review `git status --short` and `git diff --cached` before pushing. Never force-add ignored files.
- If a secret was exposed, rotate it immediately. Ignoring or deleting the file later does not remove it from Git history.

## Troubleshooting

| Symptom | First check |
|---|---|
| Docker engine unavailable | Start Docker Desktop and verify `docker info` |
| Nothing listed by Compose | Check your working directory and run the startup script |
| Website unavailable | Check gateway and web logs, port 8080 and Docker status |
| No email code | Check sender settings, spam folder, delivery limits and app password. Request a fresh code after restarting the API |
| Admin login rejected | Use the separate admin form with the Docker admin credentials |
| Dashboard seems empty | Check the signed-in account and the Compose project name. Avoid deleting volumes |
| Groq unavailable | Verify the model and key locally using Test Groq. Supported local requests still work |
| Gateway returns 502 after rebuilding | Confirm api and web are running and restart gateway |
| Upload rejected | Check CSV size, unique headers, row count, column count and valid quoting |

## Scope and limitations

This version is a private local deployment. The gateway binds to the loopback interface. Before public use review HTTPS, session revocation, admin MFA, persistent rate limits, storage quotas, ML job isolation, external AI consent, data retention and tested disaster recovery. User JWTs may remain valid after logout or password changes. OTP requests and admin sessions are process-local. The PDF uses standard fonts with limited support for some scripts.

See [deployment notes](docs/Preview-notes.md) and [the interview walkthrough](docs/Interview.md).
