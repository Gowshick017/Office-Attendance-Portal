# Autonomous Laptop Startup Face Recognition & Attendance System
## TRIVIK TECHNOLOGIES | AttendFlow AI Agentic Architecture

---

## 1. Overview & Purpose

The **Autonomous Laptop Startup Face Recognition & Attendance System** marks attendance automatically within seconds as soon as an employee powers on their laptop and signs into Windows.

### Zero-Touch Highlights:
- **Zero Website Opening**: The employee is never required to open a web browser.
- **Zero Button Clicking**: No forms, buttons, or credential inputs needed to mark daily attendance.
- **Instant Background Execution (< 2 Seconds)**: Bypasses the default Windows Explorer 5-minute startup delay by registering native Windows Task Scheduler logon triggers with `PT0S` delay and setting `StartupDelayInMSec = 0`.
- **Headless Background Agent (`pythonw.exe`)**: Runs silently in the background with zero command-prompt windows or visual flicker.
- **Adaptive Multi-Backend Camera Driver**: Probes DirectShow, Native, and Media Foundation backends in parallel with single-frame buffers for instant camera initialization.
- **Fast Biometric AI Matching**: 128-D normalized facial landmark vector extraction with anti-spoofing micro-motion liveness verification (3-frame convergence in ~0.3s).
- **Instant Camera Hardware Release**: As soon as verification finishes, camera tracks and hardware handles are closed and released, turning the physical camera LED off immediately.
- **Multi-User Deduplication**: Prevents duplicate attendance entries on the same day while properly isolating records for different employees.
- **Desktop Notifications & Chimes**: Native Windows Action Center toasts and floating top-level cards provide immediate confirmation.

---

## 2. The AI Agentic Architecture

```mermaid
flowchart TD
    A["1. Laptop Powered ON & Windows Desktop Logon"] --> B["2. Instant Startup Triggers (0s Delay)"]
    B --> C["Task Scheduler (Priority 4) + Explorer (StartupDelay=0)"]
    C --> D["3. AttendFlow AI Agent Daemon (pythonw.exe)"]
    D --> E["4. Fast Deduplication Sense"]
    E -- "Already Checked In Today" --> E1["Notify: 'Your attendance has already been recorded today.'<br/>Webcam Sleeps & Exits Cleanly (<100ms)"]
    E -- "Attendance Pending" --> F["5. Instant Camera Activation (<0.8s)"]
    F --> G["6. Multi-User Face Detection & Anti-Spoofing Liveness"]
    G -- "Face Verified" --> H["7. Match Enrolled Employee in Database"]
    H --> I["8. Save Attendance in SQLite attendflow.db & active_session.json"]
    I --> J["9. Immediate Camera Release (cap.release()) & LED Turn OFF"]
    J --> K["10. Windows Desktop Toast Notification & Audio Chime"]
    G -- "Timeout / Unmatched" --> L["Notify: 'Face not recognized. Please try again.'<br/>Camera Released Immediately"]
    F -- "Camera Blocked" --> M["Notify: 'Unable to access the camera. Please check camera permissions.'"]
```

---

## 3. Why the 5-Minute Delay Happened & How It Was Eliminated

| Bottleneck | Cause in Legacy Setup | AI Agentic Solution |
| :--- | :--- | :--- |
| **Windows Explorer Startup Deferral** | Windows delays items in `Startup` folder and `HKCU\Run` by up to 5 minutes until background telemetry settles. | Configured `StartupDelayInMSec = 0` under `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Serialize`, forcing immediate 0s startup. |
| **Task Scheduler Throttling** | Task Scheduler logon tasks are queued until system reaches idle state. | Implemented Multi-Tier Instant Harness: Registry Run Key + Startup Shortcut (`shell:startup`) + Priority 1 Scheduled Task + Port Mutex Lock. |
| **Blocking Pre-Camera Geolocation** | `detect_device_location()` ran synchronous PowerShell GeoWatcher and HTTP API calls before opening camera. | Moved location detection to concurrent background thread (`AsyncLocationDetector`) that runs in parallel with face scanning (0ms delay). |
| **Missing Pre-Flight Deduplication** | Pre-flight check was skipped when running silently without CLI `--email`, opening camera even if already marked. | Checks SQLite `attendance_records` directly (< 1ms). If marked today, stops camera before activation and notifies user (< 100ms). |
| **Camera Driver Latency** | Probed `CAP_MSMF` (Media Foundation) which hangs on Windows, plus 300ms retries. | Prioritized native `CAP_DSHOW` (DirectShow), single-frame buffer, MJPG fourcc, and 100ms fast backoff. |
| **Biometric & Liveness Convergence** | Punished missed frames by resetting -2; re-instantiated classifiers per run. | Smooth soft decay, pre-loaded classifiers, 2-3 frame convergence (~0.2s), and instant hardware release (`cap.release()`). |

---

## 4. Desktop Notification Specifications

The system displays desktop notifications corresponding to all four operational states:

| Status | Desktop Notification Title | Description & Behavior |
| :--- | :--- | :--- |
| **Successful** | **"Your attendance has been marked successfully!"** | Displays employee name, ID, clock-in time, and punctuality status (On-Time / Late Arrival). Plays triple-tone chime. Camera turns OFF immediately. Automatically redirects to employee dashboard. |
| **Already Marked** | **"Your attendance has already been recorded today."** | Displays today's recorded clock-in time and status. Camera remains in sleep mode to conserve battery. Deduplicated to prevent notification spam on subsequent screen unlocks. |
| **Face Not Recognized** | **"Face not recognized. Please try again."** | Displays guidance ("Face was not recognized or verification timed out. Please look directly at the webcam.") with an instant retry action. Camera turns OFF immediately. |
| **Camera Error** | **"Unable to access the camera. Please check camera permissions."** | Alerts the employee to check Windows Camera Privacy Settings (`ms-settings:privacy-webcam`). Camera handles released. |

---

## 5. Startup and Browser Limitations

### 5.1 Laptop Startup Limitations
1. **Interactive Session Requirement**: Windows security architecture prohibits services running under Session 0 (`NT AUTHORITY\SYSTEM`) from accessing hardware webcams or displaying desktop UI. AttendFlow AI runs strictly within the employee's authenticated interactive user session (`TASK_LOGON_INTERACTIVE_TOKEN`).
2. **Power State Transitions**:
   - **Cold Boot & Windows Restart**: Triggered via Task Scheduler (`TASK_TRIGGER_LOGON`) with `PT0S` zero delay, reinforced by the Windows Startup folder shortcut and Registry `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`.
   - **Modern Standby & Lid Open**: Handled by Task Scheduler session state change trigger (`TASK_SESSION_UNLOCK`).
   - **Lock Screen**: Camera hardware initialization begins as soon as the Windows desktop session is unlocked.
3. **Multi-Trigger Concurrency Protection**: Because multiple startup mechanisms (Task Scheduler logon/unlock, Startup shortcut, Registry Run key) can fire in parallel, an authoritative Windows Named Mutex (`Global\AttendFlow_LaptopStartup_Lock_Gowshick`) guarantees that only a single instance executes. Overlapping processes terminate silently within milliseconds without contention.
4. **Daily Deduplication Enforcement**: Daily attendance is strictly limited to one check-in per employee per day. If attendance is already recorded in MySQL, SQLite, or `attendance.json`, the startup engine sleeps the webcam before initialization and terminates in under 100ms.

### 5.2 Browser and Dashboard Redirection Limitations
1. **External Process Launch Boundary**: The background attendance engine runs headlessly via `pythonw.exe`. Redirection into the employee's default web browser occurs through native OS shell protocol invocation (`webbrowser.open`).
2. **Server Availability & Startup Latency**: Opening the browser before the Next.js server has bound port 3000 results in `ERR_CONNECTION_REFUSED`. The system uses `ensure_server_running()`, which verifies active HTTP 200 responses on `/api/auth/active-session` before launching the browser.
3. **Focus and Autoplay Policies**: Modern browsers (Google Chrome, Microsoft Edge) enforce security restrictions that prevent background applications from stealing foreground input focus from active full-screen applications. The dashboard opens in the user's active browser window.
4. **Zero-Touch Session Hydration**: Because browser protocol launches cannot transmit custom HTTP Authorization headers, the attendance engine writes an authenticated session handoff file (`active_session.json` and `.attendance_completed_YYYY-MM-DD.json`). The web portal's `/api/auth/active-session` endpoint validates this state, signs a JWT session cookie, and hydrates the employee's profile and attendance status seamlessly.

---

## 6. Camera Permission & Failure Behavior

### 6.1 Camera Permission Handling
- **Windows Camera Privacy Settings**: If Windows Camera Privacy (`Settings > Privacy & Security > Camera`) or "Let desktop apps access your camera" is toggled OFF, `cv2.VideoCapture` cannot open the webcam stream.
- **Hardware Failure Detection**: When camera initialization fails across all driver backends (DirectShow `CAP_DSHOW`, Media Foundation `CAP_MSMF`, and Native `CAP_ANY`), the system immediately releases pending hardware handles and displays a Crimson Red notification:
  - **Title**: *"Unable to access the camera. Please check camera permissions."*
  - **Action**: Provides an interactive shortcut button: `⚙ Camera Permissions` which directly launches `ms-settings:privacy-webcam`.

### 6.2 Hardware Device Contention
- If another application (e.g. Zoom, Microsoft Teams, Slack, Skype) has locked the webcam in exclusive mode, AttendFlow AI attempts 3 successive driver backoff retries with single-frame buffers.
- If the hardware remains locked, the camera is released and an informative notification is dispatched without crashing or hanging the operating system.

### 6.3 Face Recognition Timeout & Occlusion
- **20-Second Verification Window**: The biometric scanner scans for face landmarks and anti-spoofing micro-motions. If lighting is insufficient, the employee is facing away, or no enrolled face is matched within 20 seconds:
  1. The scanning loop breaks immediately.
  2. The camera hardware is released (`cap.release()`), turning the camera LED off instantly.
  3. A top-level Amber notification is surfaced: *"Face not recognized. Please try again."*
  4. An interactive action button: `🔄 Retry Face Recognition Now` allows the employee to trigger a fresh scan with 1 click without restarting their laptop.

### 6.4 Guaranteed Battery & Privacy Release
- In all execution paths (success, duplicate detected, timeout, error, or user dismissal), the camera release routine in the `finally` block executes unconditionally. The webcam LED never remains illuminated after the scan concludes.

---

## 7. Verification & Management Commands

### 1-Click Batch Runners:
- **`setup_laptop_startup.bat`**: Configures the 4-layer instant startup service (Scheduled Task, Explorer 0-delay, Startup shortcut, Registry Run key).
- **`test_face_recognition.bat`**: Runs the facial recognition HUD immediately for interactive testing and camera tuning.
- **`remove_laptop_startup.bat`**: Unregisters all startup hooks and disables auto-launch.

### Manual Verification Command:
```powershell
# Run the silent background agent directly:
python backend/scripts/laptop_startup_attendance.py --silent

# Check scheduled task status:
schtasks /query /tn "AttendFlow_Laptop_Startup" /fo list
```
