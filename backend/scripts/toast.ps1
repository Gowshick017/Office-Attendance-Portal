param (
    [string]$Title = "Your attendance has been marked successfully!",
    [string]$Message = "Welcome, T S Gowshick (TT-7821)",
    [string]$Subtitle = "TRIVIK Technologies Attendance Portal",
    [string]$Status = "success"
)

try {
    [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null
    [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] > $null

    $audioSrc = switch ($Status) {
        "success" { "ms-winsoundevent:Notification.Default" }
        "already_marked" { "ms-winsoundevent:Notification.Default" }
        "face_not_recognized" { "ms-winsoundevent:Notification.Reminder" }
        "camera_error" { "ms-winsoundevent:Notification.Looping.Alarm2" }
        default { "ms-winsoundevent:Notification.Default" }
    }

    $template = @"
<toast duration="short">
    <visual>
        <binding template="ToastGeneric">
            <text>$Title</text>
            <text>$Message</text>
            <text>$Subtitle</text>
        </binding>
    </visual>
    <audio src="$audioSrc" />
</toast>
"@

    $xml = New-Object Windows.Data.Xml.Dom.XmlDocument
    $xml.LoadXml($template)
    $toast = [Windows.UI.Notifications.ToastNotification]::new($xml)
    
    # Use PowerShell's registered AUMID for guaranteed notification delivery in Action Center
    $appId = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe'
    $notifier = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($appId)
    $notifier.Show($toast)
} catch {
    # System.Windows.Forms NotifyIcon Fallback for older Windows or when WinRT is constrained
    try {
        Add-Type -AssemblyName System.Windows.Forms
        Add-Type -AssemblyName System.Drawing
        $notify = New-Object System.Windows.Forms.NotifyIcon
        $notify.Icon = if ($Status -in @("camera_error", "face_not_recognized", "error")) {
            [System.Drawing.SystemIcons]::Warning
        } else {
            [System.Drawing.SystemIcons]::Information
        }
        $notify.BalloonTipTitle = $Title
        $notify.BalloonTipText = "$Message`n$Subtitle"
        $notify.Visible = $True
        $notify.ShowBalloonTip(5000)
        Start-Sleep -Seconds 1
        $notify.Dispose()
    } catch {
        Write-Host "[$Title] $Message"
    }
}
