param (
    [string]$Title = "AttendFlow AI Attendance",
    [string]$Message = "Attendance Marked Successfully!"
)

try {
    Add-Type -AssemblyName System.Windows.Forms
    Add-Type -AssemblyName System.Drawing
    $notify = New-Object System.Windows.Forms.NotifyIcon
    $notify.Icon = [System.Drawing.SystemIcons]::Information
    $notify.BalloonTipTitle = $Title
    $notify.BalloonTipText = $Message
    $notify.Visible = $True
    $notify.ShowBalloonTip(5000)
    Start-Sleep -Seconds 2
    $notify.Dispose()
} catch {
    # Fallback if notify icon fails
    Write-Host "Notification: $Title - $Message"
}
