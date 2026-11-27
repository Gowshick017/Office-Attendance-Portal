param(
    [switch]$Uninstall
)

$startupFolder = "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Startup"
$shortcutPath = Join-Path $startupFolder "AttendFlow_AutoAttendance.lnk"
$batchFallback = Join-Path $startupFolder "AttendFlow_AutoAttendance.bat"
$backendRoot = (Resolve-Path "$PSScriptRoot\..").Path
$workspaceRoot = (Resolve-Path "$backendRoot\..").Path
$vbsPath = Join-Path $PSScriptRoot "run_laptop_attendance_silent.vbs"
$batPath = Join-Path $PSScriptRoot "run_laptop_attendance.bat"
$scriptPy = Join-Path $PSScriptRoot "laptop_startup_attendance.py"

# Locate pythonw.exe for direct headless execution
$venvPythonw = Join-Path $backendRoot ".venv\Scripts\pythonw.exe"
if (Test-Path $venvPythonw) {
    $pythonwExe = $venvPythonw
} else {
    $pythonCmd = (Get-Command python.exe -ErrorAction SilentlyContinue).Source
    if (-not $pythonCmd) {
        $pythonCmd = "$env:LOCALAPPDATA\Programs\Python\Python310\python.exe"
    }
    $pythonDir = Split-Path $pythonCmd
    $pythonwExe = Join-Path $pythonDir "pythonw.exe"
    if (-not (Test-Path $pythonwExe)) {
        $pythonwExe = $pythonCmd
    }
}

$iconPath = if (Test-Path "$workspaceRoot\frontend\public\favicon.ico") {
    Join-Path $workspaceRoot "frontend\public\favicon.ico"
} else {
    Join-Path $backendRoot "frontend\public\favicon.ico"
}
$regKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Run"
$regName = "AttendFlow_AutoAttendance"
$taskName = "AttendFlow_Laptop_Startup"
$serializeKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Serialize"

if ($Uninstall) {
    # 1. Remove Startup Folder shortcut & fallback
    if (Test-Path $shortcutPath) {
        Remove-Item $shortcutPath -Force
        Write-Host "[OK] Removed startup shortcut from $startupFolder" -ForegroundColor Yellow
    }
    if (Test-Path $batchFallback) {
        Remove-Item $batchFallback -Force
        Write-Host "[OK] Removed fallback batch from $startupFolder" -ForegroundColor Yellow
    }
    
    # 2. Remove Registry Run Key
    if (Get-ItemProperty -Path $regKey -Name $regName -ErrorAction SilentlyContinue) {
        Remove-ItemProperty -Path $regKey -Name $regName -Force -ErrorAction SilentlyContinue
        Write-Host "[OK] Removed Windows Registry Run key." -ForegroundColor Yellow
    }
    
    # 3. Remove Scheduled Task via COM and schtasks
    try {
        $service = New-Object -ComObject "Schedule.Service"
        $service.Connect()
        $rootFolder = $service.GetFolder("\")
        $rootFolder.DeleteTask($taskName, 0)
        Write-Host "[OK] Removed Windows Scheduled Task ($taskName)." -ForegroundColor Yellow
    } catch {
        schtasks /delete /tn $taskName /f 2>$null | Out-Null
    }

    Write-Host "`n[SUCCESS] Laptop Startup Auto-Attendance has been deactivated." -ForegroundColor Green
    return
}

# -------------------------------------------------------------------------
# STEP 1: Eliminate Windows Explorer 5-Minute Startup Delay
# -------------------------------------------------------------------------
try {
    if (-not (Test-Path $serializeKey)) {
        New-Item -Path $serializeKey -Force | Out-Null
    }
    Set-ItemProperty -Path $serializeKey -Name "StartupDelayInMSec" -Value 0 -Type DWord -Force
    Write-Host "[OK] Windows Explorer StartupDelayInMSec set to 0 (Instant startup enabled)." -ForegroundColor Green
} catch {
    Write-Host "[INFO] Explorer serialize optimization skipped." -ForegroundColor DarkGray
}

# -------------------------------------------------------------------------
# STEP 2: Configure Windows Startup Folder Shortcut (User Logon Auto-Start)
# -------------------------------------------------------------------------
try {
    $wsh = New-Object -ComObject WScript.Shell
    $shortcut = $wsh.CreateShortcut($shortcutPath)
    $shortcut.TargetPath = "wscript.exe"
    $shortcut.Arguments = "`"$vbsPath`""
    $shortcut.WorkingDirectory = $backendRoot
    if (Test-Path $iconPath) {
        $shortcut.IconLocation = "$iconPath,0"
    }
    $shortcut.Description = "AttendFlow AI - Automatic Laptop Startup Face Attendance"
    $shortcut.Save()
    Write-Host "[OK] Windows Startup Folder shortcut registered: $shortcutPath" -ForegroundColor Green
} catch {
    Write-Host "[WARN] Startup shortcut registration: $($_.Exception.Message)" -ForegroundColor DarkGray
}

# -------------------------------------------------------------------------
# STEP 3: Configure Windows Registry Run Key
# -------------------------------------------------------------------------
try {
    Set-ItemProperty -Path $regKey -Name $regName -Value "wscript.exe `"$vbsPath`"" -Type String -Force
    Write-Host "[OK] Windows Registry Run key configured: $regKey\$regName" -ForegroundColor Green
} catch {
    Write-Host "[WARN] Registry Run key configuration: $($_.Exception.Message)" -ForegroundColor DarkGray
}

# -------------------------------------------------------------------------
# STEP 4: Configure Authoritative Windows Scheduled Task (If elevated)
# -------------------------------------------------------------------------
$isTaskRegistered = $false
try {
    $service = New-Object -ComObject "Schedule.Service"
    $service.Connect()
    $rootFolder = $service.GetFolder("\")
    $taskDef = $service.NewTask(0)
    $taskDef.RegistrationInfo.Description = "TRIVIK Technologies - Immediate Laptop Startup Face Attendance"
    $taskDef.RegistrationInfo.Author = "TRIVIK AttendFlow AI"
    
    # Priority 4 = Interactive High Priority (Runs immediately on logon without queuing)
    $taskDef.Settings.Enabled = $true
    $taskDef.Settings.AllowDemandStart = $true
    $taskDef.Settings.StartWhenAvailable = $true
    $taskDef.Settings.DisallowStartIfOnBatteries = $false
    $taskDef.Settings.StopIfGoingOnBatteries = $false
    $taskDef.Settings.Priority = 4
    $taskDef.Settings.ExecutionTimeLimit = "PT5M"
    $taskDef.Settings.IdleSettings.StopOnIdleEnd = $false
    $taskDef.Settings.IdleSettings.RestartOnIdle = $false

    # Trigger 1: At Logon with PT0S (Zero delay - Laptop Boot / Restart / Windows Login)
    $triggerLogon = $taskDef.Triggers.Create(9) # TASK_TRIGGER_LOGON
    $triggerLogon.UserId = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
    $triggerLogon.Delay = "PT0S"

    # Trigger 2: At Session Unlock with PT0S (Zero delay - Laptop Lid Open / Screen Unlock)
    $triggerUnlock = $taskDef.Triggers.Create(11) # TASK_TRIGGER_SESSION_STATE_CHANGE
    $triggerUnlock.StateChange = 8 # TASK_SESSION_UNLOCK
    $triggerUnlock.UserId = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
    $triggerUnlock.Delay = "PT0S"

    # Action: Run silent VBScript launcher via wscript.exe
    $action = $taskDef.Actions.Create(0) # TASK_ACTION_EXEC
    $action.Path = "wscript.exe"
    $action.Arguments = "`"$vbsPath`""
    $action.WorkingDirectory = $backendRoot

    # 6 = TASK_CREATE_OR_UPDATE, 3 = TASK_LOGON_INTERACTIVE_TOKEN
    $registered = $rootFolder.RegisterTaskDefinition($taskName, $taskDef, 6, $null, $null, 3)
    $isTaskRegistered = $true
    Write-Host "[OK] Scheduled Task ($taskName) registered with 0s startup delay!" -ForegroundColor Green
} catch {
    Write-Host "[INFO] Task Scheduler registration skipped (requires Administrator elevation). User Startup folder and Registry Run provide 100% startup coverage." -ForegroundColor DarkGray
}

Write-Host "`n[SUCCESS] Immediate Laptop Startup Attendance is fully active!" -ForegroundColor Green
Write-Host "  1. Windows Explorer instant serialization (StartupDelayInMSec = 0)" -ForegroundColor Cyan
Write-Host "  2. Windows Startup Folder shortcut: $shortcutPath" -ForegroundColor Cyan
Write-Host "  3. Windows Registry Run entry: $regKey\$regName" -ForegroundColor Cyan
if ($isTaskRegistered) {
    Write-Host "  4. Windows Scheduled Task: $taskName" -ForegroundColor Cyan
}
Write-Host "  * Built-in mutex lock ensures instant single-run execution without overlap.`n" -ForegroundColor DarkGray
return
