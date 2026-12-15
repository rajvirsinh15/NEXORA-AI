$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
node .\init.cjs
if($LASTEXITCODE){throw 'Check Node.js.'}
if(!(Get-Command docker -ErrorAction SilentlyContinue)){throw 'Docker Compose is required. Your Windows app is unchanged.'}
docker compose up --build -d
if($LASTEXITCODE){throw 'Preview failed. Check build output.'}
Write-Host 'After startup open http://localhost:8080/login'
