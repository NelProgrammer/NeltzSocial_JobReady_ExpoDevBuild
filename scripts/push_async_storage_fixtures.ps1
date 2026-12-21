param(
    [string]$Package = "com.neltzsocial.jobready.offline",
    [string]$Device = "emulator-5554"
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Py = Join-Path $PSScriptRoot "inject_full_resumes.py"
$Db = Join-Path $env:TEMP "RKStorage.bin"

python $Py
if (-not (Test-Path $Db)) { throw "inject_full_resumes.py did not create $Db" }

$remoteTmp = "/data/local/tmp/jobready_RKStorage"
$localDbName = "RKStorage"

cmd.exe /c "adb -s $Device push `"$Db`" $remoteTmp 2>&1"
if ($LASTEXITCODE -ne 0) { throw "adb push failed" }

$injectSql = @"
.open $remoteTmp
ATTACH DATABASE '$remoteTmp' AS inj;
"@
# Merge into app RKStorage via run-as (debuggable APK required)
$merge = @"
cp $remoteTmp databases/$localDbName
chmod 660 databases/$localDbName
"@

$runAs = "adb -s $Device shell run-as $Package sh -c `"mkdir -p databases && cp $remoteTmp databases/$localDbName && chmod 660 databases/$localDbName`" 2>&1"
$out = cmd.exe /c $runAs
if ($LASTEXITCODE -ne 0) {
    throw "run-as inject failed (install a debuggable APK for fixture injection): $out"
}

Write-Host "[OK] Injected canonical ns_jr_data_userProfile_* fixtures into $Package on $Device" -ForegroundColor Green