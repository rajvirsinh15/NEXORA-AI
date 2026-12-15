$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$env:NX_ADMIN_EMAIL=(Read-Host 'Admin email').Trim()
$one=Read-Host 'Unique administrator password, minimum 12 characters' -AsSecureString
$two=Read-Host 'Confirm password' -AsSecureString
try {
 $env:NX_ADMIN_PASS=[System.Net.NetworkCredential]::new('owner',$one).Password
 $env:NX_ADMIN_CONFIRM=[System.Net.NetworkCredential]::new('owner',$two).Password
 docker compose exec -T -e NX_ADMIN_EMAIL -e NX_ADMIN_PASS -e NX_ADMIN_CONFIRM api node setupOwner.cjs
 if($LASTEXITCODE){throw 'Check administrator setup.'}
 Write-Host 'Use http://localhost:8080/admin/login for this preview.'
}finally{
 $env:NX_ADMIN_EMAIL=$null
 $env:NX_ADMIN_PASS=$null
 $env:NX_ADMIN_CONFIRM=$null
 $one.Dispose()
 $two.Dispose()
}
