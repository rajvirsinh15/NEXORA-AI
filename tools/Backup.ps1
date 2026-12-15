param([string]$Project='D:\Final Project\NEXORA-Deployment',[string]$DecryptFolder='')
$ErrorActionPreference='Stop'
$first=Read-Host 'Backup passphrase (at least 16 characters, keep it in a password manager)' -AsSecureString
try {
 $env:NEXORA_ARCHIVE_SECRET=[System.Net.NetworkCredential]::new('backup',$first).Password
 if($DecryptFolder){
  node "$PSScriptRoot\archive.cjs" decrypt $DecryptFolder
 } else {
  $second=Read-Host 'Repeat backup passphrase' -AsSecureString
  if($env:NEXORA_ARCHIVE_SECRET -cne [System.Net.NetworkCredential]::new('backup',$second).Password){throw 'Passphrases do not match.'}
  node "$PSScriptRoot\archive.cjs" backup $Project
 }
 if($LASTEXITCODE -ne 0){throw 'Operation failed. Read the previous message.'}
} finally {
 $env:NEXORA_ARCHIVE_SECRET=$null
 $first.Dispose()
 if($second){$second.Dispose()}
}
