# Back up and restore Nexora

GitHub holds clean source. The live MySQL database, application secrets, accounts, chat history, uploads and trained models are separate. Keep them outside the repository. These steps are for the Docker preview on Windows with Node 22, Windows tar and Docker Compose. The earlier standalone port 3000 project and its host MySQL database are separate and are not captured.

## Create an encrypted snapshot

Finish training and stop editing files. Leave all four Docker services running. Run from the extracted source directory in PowerShell.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tools\Backup.ps1 -Project "D:\Final Project\NEXORA-Deployment"
```

Use a unique passphrase of 16 or more characters. Save it separately in a password manager. There is no recovery key. The script archives the deployment directory including its .env, excluding Git metadata, dependencies and caches. It briefly stops the gateway and API while dumping MySQL and archiving files from both data volumes. It attempts to restart them even on failure. If interrupted run docker compose start api gateway from the deployment directory.

The timestamped Nexora-Private folder beside the deployment contains three AES-256-GCM files and a COMPLETE marker. Each file is verified by decrypting it to a discard stream. Keep the entire completed folder together. Save a second copy on another drive. A successful integrity check cannot verify that a database restore works.

## Rehearse recovery in isolation

Use a trusted private computer. The following creates plaintext files, including credentials, under the backup folder. Never put that folder in Git. Substitute the actual timestamp.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tools\Backup.ps1 -DecryptFolder "D:\Final Project\Nexora-Private-TIMESTAMP"
```

Open the new decrypted folder in PowerShell. Use a new empty directory and a unique Docker project name. Do not reuse an existing project name. This example uses a separate local port. Use this local backup only if you trust its contents, including saved models.

```powershell
$ErrorActionPreference = "Stop"
$restore = Join-Path $PWD ("restore-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $restore | Out-Null
tar -xzf source.tar.gz -C $restore
if ($LASTEXITCODE) { throw "Source extraction failed" }
Set-Location $restore
$yaml = [IO.File]::ReadAllText("$restore\compose.yaml").Replace("127.0.0.1:8080:80","127.0.0.1:8181:80")
[IO.File]::WriteAllText("$restore\compose.yaml",$yaml)
docker compose up -d --wait db
if ($LASTEXITCODE) { throw "Database did not start" }
docker compose cp ..\database.sql db:/tmp/nexora-restore.sql
if ($LASTEXITCODE) { throw "SQL copy failed" }
docker compose exec -T db sh -c 'export MYSQL_PWD=$MYSQL_ROOT_PASSWORD; mysql -uroot nexora < /tmp/nexora-restore.sql && rm /tmp/nexora-restore.sql'
if ($LASTEXITCODE) { throw "SQL import failed" }
docker compose build api web
if ($LASTEXITCODE) { throw "Image build failed" }
cmd.exe /d /c 'docker compose run --rm --no-deps -T api tar -xzf - < ..\files.tar.gz'
if ($LASTEXITCODE) { throw "Volume import failed" }
docker compose up -d
docker compose ps
```

Open http://localhost:8181/login and check a known account, dataset, report and model. The admin link uses the current host on this alternate port. Verify the original deployment remains available on port 8080. Use docker compose down inside the recovery directory to stop the rehearsal. Protect or remove decrypted copies after verification. Keep the encrypted set and its passphrase in separate safe locations. Do not run docker compose down -v on the working deployment.
