# verify-setup.ps1 - Kiểm chứng toàn vẹn môi trường KHKT SignCam (Antigravity + RPi4B + WebApp)
# Chạy từ root project: powershell -ExecutionPolicy Bypass -File scripts/ops/verify-setup.ps1
param(
    [switch]$SkipTests,
    [switch]$SkipBuild
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)

Write-Host '=== 1. Kiểm tra công cụ cốt lõi ===' -ForegroundColor Cyan
node --version
npm --version
git --version

$venvPy = Join-Path $root '.venv\Scripts\python.exe'
if (Test-Path $venvPy) {
    Write-Host "Python (.venv): $(& $venvPy --version)"
} else {
    Write-Host 'Cảnh báo: Chưa thấy .venv\Scripts\python.exe — dùng python hệ thống' -ForegroundColor Yellow
    python --version
    $venvPy = 'python'
}

if (Get-Command pio -ErrorAction SilentlyContinue) {
    pio --version
} else {
    Write-Host 'PlatformIO: chưa cài (tùy chọn — chỉ cần nếu build lại archive ESP32-S3 cũ)' -ForegroundColor DarkGray
}

Write-Host '=== 2. Kiểm tra tệp hệ thống Antigravity & mô hình cốt lõi ===' -ForegroundColor Cyan
$requiredFiles = @(
    'GEMINI.md',
    'AGENTS.md',
    'ANCHOR.md',
    'BACKLOG.md',
    'SETUP-MAY-MOI.md',
    '.agents\PROJECT_MEMORY.md',
    'docs\HARDWARE_SIGNCAM.md',
    'scripts\rpi4_edge\server.py',
    'scripts\rpi4_edge\database.py',
    'src\data\edgeDatabaseClient.js',
    'public\models\signnet_vsl_int8.onnx',
    'public\models\vsl_clean_templates.json',
    'public\models\lesson_templates.json',
    'public\wasm\vision_wasm_internal.wasm',
    'public\ort-wasm\ort-wasm-simd-threaded.wasm'
)

$missing = @()
foreach ($rel in $requiredFiles) {
    if (-not (Test-Path (Join-Path $root $rel))) {
        $missing += $rel
    }
}
if ($missing.Count -gt 0) {
    Write-Host 'Thiếu tệp bắt buộc:' -ForegroundColor Red
    $missing | ForEach-Object { Write-Host "  - $_" -ForegroundColor Red }
    throw 'VERIFY FAIL - thiếu tệp cốt lõi (hãy chạy npm install để tạo public/wasm và public/ort-wasm)'
}
Write-Host "Tất cả $($requiredFiles.Count) tệp cốt lõi & WASM đều có mặt." -ForegroundColor Green

Push-Location $root
try {
    Write-Host '=== 3. Kiểm tra đồng bộ app.html <-> spa.html & TypeScript ===' -ForegroundColor Cyan
    node scripts/build/sync-spa-html.mjs --check
    if ($LASTEXITCODE -ne 0) { throw 'HTML parity check failed' }

    npm run typecheck
    if ($LASTEXITCODE -ne 0) { throw 'TypeScript typecheck failed' }

    if (-not $SkipTests) {
        Write-Host '=== 4. Chạy Vitest (Frontend + Hardware Sync + AI Pipeline) ===' -ForegroundColor Cyan
        npx vitest run
        if ($LASTEXITCODE -ne 0) { throw 'Vitest failed' }

        Write-Host '=== 5. Chạy Pytest (ML Pipeline + RPi4B Edge SQLite + Bridge Proxy) ===' -ForegroundColor Cyan
        & $venvPy -m pytest src/khkt_signcam/ tests/test_rpi4_edge_daemon.py tests/test_esp32_bridge_token_proxy.py -q
        if ($LASTEXITCODE -ne 0) { throw 'Pytest failed' }
    }

    if (-not $SkipBuild) {
        Write-Host '=== 6. Chạy Production Build ===' -ForegroundColor Cyan
        npm run build
        if ($LASTEXITCODE -ne 0) { throw 'Vite production build failed' }
    }
} finally {
    Pop-Location
}

Write-Host '=== VERIFY SETUP PASS 100% ===' -ForegroundColor Green
