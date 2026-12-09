# INNOVA AIR CONDITION — Start Overnight Automation
param([switch]$DryRun)

$project = "c:\Users\aleja\Downloads\HVAC-YAN\hvac-yan"
$orchestrator = "$project\automation\orchestrator.py"
$logDir = "$project\automation\logs"
$stopFlag = "$project\automation\stop.flag"

# Remove stop flag if exists
if (Test-Path $stopFlag) { Remove-Item $stopFlag -Force }

# Ensure log dir
New-Item -ItemType Directory -Force -Path $logDir | Out-Null

$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$logFile = "$logDir\overnight-$timestamp.log"

Write-Host "======================================" -ForegroundColor Cyan
Write-Host "INNOVA AIR CONDITION — OVERNIGHT START" -ForegroundColor Cyan
Write-Host "======================================" -ForegroundColor Cyan
Write-Host "Project: $project"
Write-Host "Log: $logFile"
Write-Host "Time: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"

if ($DryRun) {
    Write-Host "`n[DRY RUN MODE]" -ForegroundColor Yellow
    & python $orchestrator --dry-run 2>&1 | Tee-Object -FilePath $logFile
} else {
    Write-Host "`nStarting orchestrator in background..." -ForegroundColor Green

    $proc = Start-Process python -ArgumentList "$orchestrator" `
        -WorkingDirectory $project `
        -RedirectStandardOutput $logFile `
        -RedirectStandardError "$logDir\overnight-err-$timestamp.log" `
        -PassThru -WindowStyle Hidden

    $pidFile = "$project\automation\orchestrator.pid"
    $proc.Id | Out-File $pidFile -Encoding utf8

    Write-Host ""
    Write-Host "======================================" -ForegroundColor Green
    Write-Host "AUTOMATION STATUS: RUNNING" -ForegroundColor Green
    Write-Host "======================================" -ForegroundColor Green
    Write-Host "PID: $($proc.Id)"
    Write-Host "Log: $logFile"
    Write-Host "State: $project\automation\state.json"
    Write-Host "PID file: $pidFile"
    Write-Host ""
    Write-Host "To monitor: Get-Content '$logFile' -Wait -Tail 20"
    Write-Host "To stop safely: New-Item '$stopFlag' -ItemType File -Force"
    Write-Host "Or run: $project\automation\stop-overnight.ps1"
}
