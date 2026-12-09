# INNOVA AIR CONDITION — Stop Overnight Automation Safely
$project = "c:\Users\aleja\Downloads\HVAC-YAN\hvac-yan"
$stopFlag = "$project\automation\stop.flag"
$pidFile = "$project\automation\orchestrator.pid"

Write-Host "Requesting graceful stop..." -ForegroundColor Yellow

# Set stop flag (orchestrator checks this between tasks)
New-Item -ItemType File -Path $stopFlag -Force | Out-Null
Write-Host "Stop flag created: $stopFlag"

# Wait up to 30s for graceful stop
$waited = 0
if (Test-Path $pidFile) {
    $pid_val = Get-Content $pidFile
    Write-Host "Waiting for PID $pid_val to exit (up to 30s)..."
    while ($waited -lt 30) {
        $proc = Get-Process -Id $pid_val -ErrorAction SilentlyContinue
        if (-not $proc) {
            Write-Host "Process stopped gracefully." -ForegroundColor Green
            break
        }
        Start-Sleep 2
        $waited += 2
    }
    # Force kill if still running
    $proc = Get-Process -Id $pid_val -ErrorAction SilentlyContinue
    if ($proc) {
        Write-Host "Force stopping process $pid_val..." -ForegroundColor Red
        Stop-Process -Id $pid_val -Force
    }
    Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
}

Write-Host "Automation stopped." -ForegroundColor Green

# Show final state
$stateFile = "$project\automation\state.json"
if (Test-Path $stateFile) {
    Write-Host "`nFinal state:" -ForegroundColor Cyan
    Get-Content $stateFile
}
