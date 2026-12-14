#Requires -Version 5.1
<#
.SYNOPSIS
    Reverses every quarantine move recorded in archive/cleanup-2026-12/MOVE_LOG.csv.
.PARAMETER DryRun
    Preview restore actions without moving files.
.PARAMETER Force
    Overwrite existing destination files if present.
#>
param(
    [switch]$DryRun,
    [switch]$Force
)

$ErrorActionPreference = 'Stop'
$ArchiveDir = $PSScriptRoot
$RepoRoot = Split-Path -Parent (Split-Path -Parent $ArchiveDir)
$MoveLogPath = Join-Path $ArchiveDir 'MOVE_LOG.csv'

if (-not (Test-Path -LiteralPath $MoveLogPath)) {
    throw "MOVE_LOG.csv not found at: $MoveLogPath"
}

$rows = Import-Csv -LiteralPath $MoveLogPath -Encoding UTF8
$restored = 0
$skipped = 0
$missing = 0

foreach ($row in $rows) {
    $srcPath = Join-Path $RepoRoot ($row.new_path -replace '/', '\')
    $dstPath = Join-Path $RepoRoot ($row.old_path -replace '/', '\')

    if (-not (Test-Path -LiteralPath $srcPath)) {
        Write-Warning "[MISSING] $($row.new_path)"
        $missing++
        continue
    }

    if ((Test-Path -LiteralPath $dstPath) -and (-not $Force)) {
        Write-Warning "[EXISTS] $($row.old_path) (use -Force to overwrite)"
        $skipped++
        continue
    }

    if ($DryRun) {
        Write-Host "[DRY-RUN] $($row.new_path) -> $($row.old_path)"
        $restored++
        continue
    }

    $dstParent = Split-Path -Parent $dstPath
    if (-not (Test-Path -LiteralPath $dstParent)) {
        New-Item -ItemType Directory -Path $dstParent -Force | Out-Null
    }

    if ($Force -and (Test-Path -LiteralPath $dstPath)) {
        Remove-Item -LiteralPath $dstPath -Force
    }

    Move-Item -LiteralPath $srcPath -Destination $dstPath
    $restored++
}

Write-Host "Restore complete: restored=$restored skipped=$skipped missing=$missing total=$($rows.Count)"
