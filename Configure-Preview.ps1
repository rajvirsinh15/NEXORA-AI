$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
node .\init.cjs
if($LASTEXITCODE){throw 'Check Node.js.'}
$file=Join-Path $PSScriptRoot '.env'
$user=(Read-Host 'Gmail sender address').Trim()
if ($user -notmatch '^[a-z0-9._+-]+@gmail\.com$'){throw 'Enter the sender Gmail address.'}
$secret=Read-Host 'Gmail app password, hidden' -AsSecureString
try {
 $pass=[System.Net.NetworkCredential]::new('mail',$secret).Password -replace '\s',''
 if($pass -notmatch '^[a-z0-9]{16}$'){throw 'Expected a 16 character Gmail App Password.'}
 $config=[IO.File]::ReadAllText($file)
 $config=$config -replace '(?m)^EMAIL_USER=.*$',("EMAIL_USER="+$user)
 $config=$config -replace '(?m)^EMAIL_PASS=.*$',("EMAIL_PASS="+$pass)
 [IO.File]::WriteAllText($file,$config,[Text.UTF8Encoding]::new($false))
 Write-Host 'Saved locally. Run Start-Preview.ps1 to apply.'
}finally{$pass=$null;$config=$null;$secret.Dispose()}
