# verify-setup.ps1 - Kiem chung toan ven KHKT SignCam
# Chay tu root project: powershell -ExecutionPolicy Bypass -File scripts/ops/verify-setup.ps1
param([switch]$SkipTests)
$ErrorActionPreference = 'Stop'
$env:Path = [System.Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [System.Environment]::GetEnvironmentVariable('Path','User')
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Write-Host '1. Kiem tra cong cu'
node --version
npm --version
python --version
git --version
pio --version
Write-Host '2. Kiem tra MANIFEST.json'
$manifestPath = Join-Path $root 'MANIFEST.json'
if (-not (Test-Path $manifestPath)) { throw 'Thieu MANIFEST.json' }
$manifest = Get-Content $manifestPath -Raw | ConvertFrom-Json
$missing = @()
$badHash = @()
foreach ($entry in $manifest.files) {
$p = Join-Path $root $entry.path
if (-not (Test-Path $p)) { $missing += $entry.path; continue }
$h = (Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash
if ($h -ne $entry.sha256) { $badHash += $entry.path }
}
Write-Host 'Tong file trong MANIFEST:'
Write-Host $manifest.files.Count
Write-Host 'Thieu:'
Write-Host $missing.Count
Write-Host 'Sai hash:'
Write-Host $badHash.Count
if ($missing.Count -gt 0) { Write-Host 'Danh sach thieu:'; $missing | ForEach-Object { Write-Host $_ }; throw 'MANIFEST FAIL - thieu file' }
if ($badHash.Count -gt 0) { Write-Host 'Danh sach sai hash:'; $badHash | ForEach-Object { Write-Host $_ }; throw 'MANIFEST FAIL - sai hash' }
Write-Host 'MANIFEST PASS'
if (-not $SkipTests) {
Push-Location $root
try {
Write-Host '3. Chay Vitest'
npx vitest run
Write-Host '4. Chay pytest'
pytest src/khkt_signcam/
} finally {
Pop-Location
}
}
Write-Host 'VERIFY PASS'
