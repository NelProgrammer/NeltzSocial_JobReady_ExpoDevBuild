param(
    [string]$Device = "emulator-5554"
)

$ErrorActionPreference = "Stop"
$Driver = Join-Path $PSScriptRoot "test_driver.ps1"
$suites = @(
    "preview_render_rules_suite",
    "layout_manifest_sidebar_suite",
    "layout_catalog_retire_suite",
    "resume_pipeline_five_step_suite",
    "preview_format_suite"
)

$failed = @()
foreach ($s in $suites) {
    Write-Host "`n========== BUNDLE: $s ==========" -ForegroundColor Cyan
    & $Driver -Suite $s -Device $Device
    if ($LASTEXITCODE -ne 0) { $failed += $s }
}

if ($failed.Count -gt 0) {
    Write-Host "[FAIL] Tier 3 bundle failed: $($failed -join ', ')" -ForegroundColor Red
    exit 1
}
Write-Host "[SUCCESS] Layout + Preview Tier 3 bundle (L-2.8) — all $($suites.Count) suites passed." -ForegroundColor Green
exit 0