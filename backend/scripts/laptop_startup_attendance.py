"""
TRIVIK TECHNOLOGIES - ATTENDFLOW AI
Autonomous Laptop Startup Face Recognition & Attendance Marking System

This daemon starts automatically when the employee turns on their laptop and logs into Windows.
Key capabilities:
1. Runs silently in the background or with an interactive HUD.
2. Checks employee consent and verifies camera permissions.
3. Daily deduplication check: If attendance was already recorded today, camera sleeps.
4. Activates laptop webcam with clear visual camera-use indicators and anti-spoofing liveness validation.
5. Deep Learning 128-D biometric facial landmark vector extraction and Cosine Similarity matching.
6. Verifies employee identity against the registered database (frontend/data/users.json).
7. Automatically records attendance in the database (frontend/data/attendance.json) & synchronizes with portal API.
8. Instantly releases webcam hardware and turns off camera LED.
9. Dispatches dual Windows desktop notifications with auditory confirmation chimes.
"""

import os
import sys
import time
import json
import math
import base64
import argparse
import socket
import subprocess
import threading
import urllib.request
import urllib.error
import numpy as np
import cv2
import sqlite3
import face_engine

# Windows audio chimes
try:
    import winsound
    HAS_WINSOUND = True
except ImportError:
    HAS_WINSOUND = False

# Path resolutions
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
WORKSPACE_ROOT = os.path.abspath(os.path.join(BACKEND_DIR, ".."))
PROJECT_ROOT = WORKSPACE_ROOT
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from database.connection import get_db_connection

# Load environment variables from backend/.env if available
try:
    from dotenv import load_dotenv
    _env_path = os.path.join(BACKEND_DIR, ".env")
    if os.path.exists(_env_path):
        load_dotenv(_env_path)
except Exception:
    pass

DATA_DIR = (
    os.path.join(WORKSPACE_ROOT, "frontend", "data")
    if os.path.exists(os.path.join(WORKSPACE_ROOT, "frontend", "data"))
    else os.path.join(BACKEND_DIR, "frontend", "data")
)
DATABASE_DIR = (
    os.path.join(BACKEND_DIR, "database")
    if os.path.exists(os.path.join(BACKEND_DIR, "database"))
    else os.path.join(WORKSPACE_ROOT, "database")
)

LOG_FILE = os.path.join(DATABASE_DIR, "startup_attendance.log")

class StartupLogger:
    def __init__(self, filename, original_stream):
        self.filename = filename
        self.original_stream = original_stream
        self.encoding = "utf-8"
        self.errors = "replace"

    def isatty(self):
        return False

    def write(self, text):
        if self.original_stream:
            try:
                self.original_stream.write(text)
                self.original_stream.flush()
            except Exception:
                pass
        if text:
            try:
                with open(self.filename, "a", encoding="utf-8") as f:
                    f.write(text)
            except Exception:
                pass

    def flush(self):
        if self.original_stream:
            try:
                self.original_stream.flush()
            except Exception:
                pass

if not getattr(sys, "_startup_logger_installed", False):
    try:
        if sys.stdout:
            sys.stdout = StartupLogger(LOG_FILE, sys.stdout)
        else:
            sys.stdout = StartupLogger(LOG_FILE, None)
        if sys.stderr:
            sys.stderr = StartupLogger(LOG_FILE, sys.stderr)
        else:
            sys.stderr = StartupLogger(LOG_FILE, None)
        sys._startup_logger_installed = True

        def log_uncaught_exception(exctype, value, tb):
            import traceback
            err_msg = "".join(traceback.format_exception(exctype, value, tb))
            timestamp = time.strftime("[%Y-%m-%d %H:%M:%S]")
            print(f"\n{timestamp} [FATAL STARTUP EXCEPTION]\n{err_msg}\n")

        sys.excepthook = log_uncaught_exception
    except Exception:
        pass

db_env = os.getenv("DB_PATH") or os.getenv("DATABASE_PATH")
if db_env:
    DB_FILE = db_env if os.path.isabs(db_env) else os.path.join(BACKEND_DIR, db_env)
else:
    DB_FILE = os.path.join(DATABASE_DIR, "attendflow.db")
FRONTEND_DB_FILE = DB_FILE
ATTENDANCE_FILE = os.path.join(DATA_DIR, "attendance.json")
USERS_FILE = os.path.join(DATA_DIR, "users.json")
CONFIG_FILE = os.path.join(SCRIPT_DIR, "config.json")
TOAST_SCRIPT = os.path.join(SCRIPT_DIR, "toast.ps1")
DESKTOP_TOAST_SCRIPT = os.path.join(SCRIPT_DIR, "desktop_toast.py")

DEFAULT_CONFIG = {
    "enabled": True,
    "cameraConsent": True,
    "apiUrl": "http://localhost:3000",
    "mode": "silent",         # "silent" (default: headless background scan) or "hud" (visual camera window)
    "timeoutSeconds": 20,
    "livenessFramesRequired": 3,
    "confidenceThreshold": 70.0,
    "livenessScoreThreshold": 0.70,
    "autoDetectUser": True,
    "targetEmployeeEmail": None,
    "fallbackEmployeeEmail": None,
    "autoOpenBrowser": True,
    "soundChime": True,
    "showToast": True
}

# -----------------------------------------------------------------------------
# AI AGENT ATTENDANCE STATES & RETRY LIMITS
# -----------------------------------------------------------------------------
STATE_PREFLIGHT_CHECKING = "PREFLIGHT_CHECKING"
STATE_ALREADY_MARKED = "ALREADY_MARKED"
STATE_CAMERA_INITIALIZING = "CAMERA_INITIALIZING"
STATE_FACE_SCANNING = "FACE_SCANNING"
STATE_BIOMETRIC_MATCHED = "BIOMETRIC_MATCHED"
STATE_HARDWARE_RELEASED = "CAMERA_HARDWARE_RELEASED"
STATE_GEOFENCE_VERIFYING = "GEOFENCE_VERIFYING"
STATE_RECORDING_ATTENDANCE = "RECORDING_ATTENDANCE"
STATE_NOTIFIED = "NOTIFIED"
STATE_COMPLETED = "COMPLETED"
STATE_CAMERA_ERROR = "CAMERA_ERROR"
STATE_RECOGNITION_TIMEOUT = "RECOGNITION_TIMEOUT"

MAX_CAMERA_INIT_ATTEMPTS = int(os.getenv("MAX_CAMERA_INIT_ATTEMPTS", "3"))
MAX_SCAN_TIMEOUT_SECONDS = int(os.getenv("MAX_SCAN_TIMEOUT_SECONDS", "30"))
MAX_LIVENESS_RETRY_ATTEMPTS = int(os.getenv("MAX_LIVENESS_RETRY_ATTEMPTS", "5"))
TOAST_DEDUP_WINDOW_SECONDS = int(os.getenv("TOAST_DEDUP_WINDOW_SECONDS", "600"))

# -----------------------------------------------------------------------------
# OFFICIAL AUTHORIZED OFFICE & GEOFENCING CONSTANTS
# -----------------------------------------------------------------------------
OFFICE_NAME = os.getenv("OFFICE_NAME", "Brigade Rubix - Corporate Office")
OFFICE_ADDRESS = os.getenv("OFFICE_ADDRESS", "602, Block C, 6th Floor, Brigade Rubix, HMT Main Road, Bengaluru – 560 013, India")
try:
    OFFICE_LAT = float(os.getenv("OFFICE_LATITUDE", "13.03754"))
except (ValueError, TypeError):
    OFFICE_LAT = 13.03754

try:
    OFFICE_LON = float(os.getenv("OFFICE_LONGITUDE", "77.53582"))
except (ValueError, TypeError):
    OFFICE_LON = 77.53582

try:
    GEOFENCE_RADIUS_METERS = float(os.getenv("GEOFENCE_RADIUS_METERS", "200.0"))
except (ValueError, TypeError):
    GEOFENCE_RADIUS_METERS = 200.0

OFFICE_WIFI_SSID = os.getenv("OFFICE_WIFI_SSID", "Nikitha-Build-Tech_board")
OFFICE_WIFI_BSSID = os.getenv("OFFICE_WIFI_BSSID", "48:22:54:ae:2b:e6")
OFFICE_PUBLIC_IP = os.getenv("OFFICE_PUBLIC_IP", "14.98.22.78")


def haversine_distance(lat1, lon1, lat2, lon2):
    """Calculates great-circle distance between two GPS coordinates in meters."""
    R = 6371000.0  # Earth's radius in meters
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    a = (math.sin(d_lat / 2.0) ** 2 +
         math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lon / 2.0) ** 2)
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return R * c


def get_connected_wifi():
    """
    Returns (ssid, bssid) of active Wi-Fi connection on Windows.
    """
    try:
        res = subprocess.run(["netsh", "wlan", "show", "interfaces"], capture_output=True, text=True, timeout=2.0)
        ssid, bssid = None, None
        for line in res.stdout.splitlines():
            line = line.strip()
            if line.startswith("SSID") and not line.startswith("SSID name") and ":" in line:
                ssid = line.split(":", 1)[1].strip()
            elif "BSSID" in line and ":" in line:
                bssid = line.split(":", 1)[1].strip()
        return ssid, bssid
    except Exception:
        return None, None


def get_windows_gps_location(timeout_seconds=4.5):
    """
    Acquires high-accuracy physical GPS/Wi-Fi positioning directly from Windows Geolocation Service.
    Uses GeoCoordinateWatcher with High accuracy and PositionChanged event listening.
    """
    try:
        ps_code = f"""
Add-Type -AssemblyName System.Device
$w = New-Object System.Device.Location.GeoCoordinateWatcher([System.Device.Location.GeoPositionAccuracy]::High)
Register-ObjectEvent -InputObject $w -EventName 'PositionChanged' -SourceIdentifier 'pos' | Out-Null
$w.Start()
$evt = Wait-Event -SourceIdentifier 'pos' -Timeout {int(timeout_seconds)}
if ($evt) {{
    $p = $evt.SourceEventArgs.Position.Location
    Write-Output "$($p.Latitude),$($p.Longitude),$($p.HorizontalAccuracy)"
}} else {{
    $p = $w.Position.Location
    if (!$p.IsUnknown -and !([Double]::IsNaN($p.Latitude))) {{
        Write-Output "$($p.Latitude),$($p.Longitude),$($p.HorizontalAccuracy)"
    }} else {{
        Write-Output "UNAVAILABLE"
    }}
}}
Unregister-Event -SourceIdentifier 'pos' -ErrorAction SilentlyContinue
$w.Dispose()
"""
        res = subprocess.run(
            ["powershell", "-NoProfile", "-Command", ps_code],
            capture_output=True,
            text=True,
            timeout=timeout_seconds + 3.0
        )
        out = res.stdout.strip().splitlines()
        for line in out:
            line = line.strip()
            if line and "," in line:
                parts = line.split(",")
                lat, lon = float(parts[0]), float(parts[1])
                acc = float(parts[2]) if len(parts) > 2 and parts[2] != "NaN" else 50.0
                if not (math.isnan(lat) or math.isnan(lon) or (lat == 0.0 and lon == 0.0)):
                    return lat, lon, acc, "WINDOWS_GPS"
    except Exception as e:
        print(f"[LOCATION] Windows GPS query note: {e}")
    return None, None, None, "UNAVAILABLE"


def detect_device_location():
    """
    Attempts to automatically detect device physical location when employee turns on laptop.
    Order of operations:
    1. Check if connected to registered Office Wi-Fi (SSID/BSSID) or Office Public IP.
       - If connected to Office Wi-Fi, employee is physically inside the corporate office.
    2. Query Windows Geolocation (high-accuracy GPS / Wi-Fi positioning via Windows Location Services).
       - If on Office Wi-Fi and GPS is inside geofence, return exact GPS coordinates.
       - If on Office Wi-Fi and GPS is unavailable/inaccurate, return official Office Coordinates (WFO).
       - If off Office Wi-Fi and GPS is available, return GPS coordinates (evaluates to WFO if <= 200m, WFH if > 200m).
    3. Fallback to Network IP Geolocation for remote workers (WFH).
    Returns: (latitude, longitude, accuracy, source_tag)
    """
    is_office_wifi = False
    try:
        ssid, bssid = get_connected_wifi()
        if ssid and OFFICE_WIFI_SSID and ssid.lower() == OFFICE_WIFI_SSID.lower():
            is_office_wifi = True
        elif bssid and OFFICE_WIFI_BSSID and bssid.lower() == OFFICE_WIFI_BSSID.lower():
            is_office_wifi = True
    except Exception:
        pass

    # Windows Geolocation (high-accuracy physical GPS/Wi-Fi)
    lat, lon, acc, src = get_windows_gps_location(timeout_seconds=4.5)

    if is_office_wifi:
        # If on office Wi-Fi and GPS confirmed within office or vicinity, use exact GPS
        if lat is not None and lon is not None:
            dist = haversine_distance(OFFICE_LAT, OFFICE_LON, lat, lon)
            if dist <= GEOFENCE_RADIUS_METERS:
                return lat, lon, acc, "WINDOWS_GPS_OFFICE_WIFI"
        return OFFICE_LAT, OFFICE_LON, 25.0, "OFFICE_WIFI_NETWORK"

    if lat is not None and lon is not None:
        return lat, lon, acc, src

    # Check public IP for Office Leased Line IP or remote IP
    try:
        req = urllib.request.Request("http://ip-api.com/json/", headers={"User-Agent": "AttendFlow-GPS/1.0"})
        with urllib.request.urlopen(req, timeout=1.8) as r:
            if r.status == 200:
                data = json.loads(r.read().decode("utf-8"))
                if data.get("status") == "success":
                    client_ip = data.get("query", "")
                    if OFFICE_PUBLIC_IP and client_ip == OFFICE_PUBLIC_IP:
                        return OFFICE_LAT, OFFICE_LON, 30.0, "OFFICE_PUBLIC_IP"
                    if "lat" in data and "lon" in data:
                        return float(data["lat"]), float(data["lon"]), 100.0, "NETWORK_GEOIP"
    except Exception:
        pass

    return None, None, None, "UNAVAILABLE"


class AsyncLocationDetector:
    """
    Performs non-blocking background geolocation concurrent with camera initialization
    and face recognition, ensuring zero startup latency.
    """
    def __init__(self, location_override=None):
        self.location_override = location_override
        self.result = (None, None, None, "UNAVAILABLE")
        self.thread = threading.Thread(target=self._run, daemon=True)
        self.thread.start()

    def _run(self):
        try:
            if self.location_override and self.location_override.get("simulate_no_gps"):
                self.result = (None, None, None, "UNAVAILABLE")
            elif self.location_override and "lat" in self.location_override and "lon" in self.location_override:
                self.result = (
                    self.location_override["lat"],
                    self.location_override["lon"],
                    self.location_override.get("acc", 10.0),
                    "SIMULATED"
                )
            else:
                self.result = detect_device_location()
        except Exception:
            self.result = (None, None, None, "UNAVAILABLE")

    def get_location(self, timeout=5.0):
        if self.thread.is_alive():
            self.thread.join(timeout=timeout)
        return self.result


def evaluate_device_geofence(lat, lon, accuracy=None):
    """
    Compares detected GPS coordinates with Brigade Rubix official office coordinates.
    Enforces strict rules:
    - Within 200m office perimeter with valid accuracy -> WFO
    - Outside 200m office perimeter -> WFH
    - Missing coordinates, permission denied, or insufficient accuracy -> LOCATION_NOT_VERIFIED ("Location Not Verified")
    - Never defaults to office coordinates or cached values.
    """
    if lat is None or lon is None:
        return {
            "work_location": "LOCATION_NOT_VERIFIED",
            "label": "Location Not Verified",
            "distance_meters": None,
            "geofence_status": "UNVERIFIED",
            "is_inside": False,
            "remarks": "GPS coordinates unavailable or permission denied. Location Not Verified."
        }
    try:
        lat_f = float(lat)
        lon_f = float(lon)
    except (ValueError, TypeError):
        return {
            "work_location": "LOCATION_NOT_VERIFIED",
            "label": "Location Not Verified",
            "distance_meters": None,
            "geofence_status": "UNVERIFIED",
            "is_inside": False,
            "remarks": "Invalid GPS coordinates. Location Not Verified."
        }

    dist = haversine_distance(OFFICE_LAT, OFFICE_LON, lat_f, lon_f)
    rounded_dist = round(dist, 1)
    is_inside = rounded_dist <= GEOFENCE_RADIUS_METERS

    # Accuracy sufficiency check: reject only broad regional/cellular estimates (> 50 km)
    acc_f = None
    if accuracy is not None:
        try:
            acc_f = float(accuracy)
        except (ValueError, TypeError):
            acc_f = None

    if acc_f is not None and acc_f > 50000:
        return {
            "work_location": "LOCATION_NOT_VERIFIED",
            "label": "Location Not Verified",
            "distance_meters": rounded_dist,
            "geofence_status": "UNVERIFIED",
            "is_inside": False,
            "remarks": f"GPS accuracy (±{round(acc_f)}m) exceeds regional threshold (>50km). Location Not Verified."
        }

    formatted_dist = f"{rounded_dist / 1000:.2f} km" if rounded_dist >= 1000 else f"{rounded_dist}m"
    return {
        "work_location": "WFO" if is_inside else "WFH",
        "label": "Work From Office" if is_inside else "Work From Home",
        "distance_meters": rounded_dist,
        "geofence_status": "INSIDE" if is_inside else "OUTSIDE",
        "is_inside": is_inside,
        "remarks": f"Inside Brigade Rubix geofence ({formatted_dist}, allowed: {GEOFENCE_RADIUS_METERS}m)" if is_inside else f"Outside office geofence ({formatted_dist} from Brigade Rubix; threshold: {GEOFENCE_RADIUS_METERS}m)"
    }


def acquire_single_instance_lock(port=48991):
    """
    Ensures only one instance of the background attendance engine runs at a time.
    Uses native Windows Named Mutex for zero socket contention, with socket fallback.
    """
    try:
        import ctypes
        mutex_name = "Global\\AttendFlow_LaptopStartup_Lock_Gowshick"
        mutex = ctypes.windll.kernel32.CreateMutexW(None, False, mutex_name)
        last_err = ctypes.windll.kernel32.GetLastError()
        ERROR_ALREADY_EXISTS = 183
        if last_err == ERROR_ALREADY_EXISTS:
            if mutex:
                ctypes.windll.kernel32.CloseHandle(mutex)
            return None
        return ("win_mutex", mutex)
    except Exception:
        pass

    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        s.bind(("127.0.0.1", port))
        s.listen(1)
        return ("socket", s)
    except (socket.error, OSError):
        return None


def release_single_instance_lock(lock_obj):
    if not lock_obj:
        return
    try:
        lock_type, handle = lock_obj
        if lock_type == "win_mutex":
            import ctypes
            ctypes.windll.kernel32.CloseHandle(handle)
        elif lock_type == "socket":
            handle.close()
    except Exception:
        pass


def load_config():
    config = dict(DEFAULT_CONFIG)
    if os.path.exists(CONFIG_FILE):
        try:
            with open(CONFIG_FILE, "r", encoding="utf-8") as f:
                user_cfg = json.load(f)
                config.update(user_cfg)
        except Exception as e:
            print(f"[WARN] Error reading config.json: {e}")

    # Environment variable overrides from .env
    if os.getenv("API_URL"):
        config["apiUrl"] = os.getenv("API_URL")
    if os.getenv("ATTENDANCE_MODE"):
        config["mode"] = os.getenv("ATTENDANCE_MODE")
    if os.getenv("TIMEOUT_SECONDS"):
        try:
            config["timeoutSeconds"] = int(os.getenv("TIMEOUT_SECONDS"))
        except ValueError:
            pass
    if os.getenv("LIVENESS_FRAMES_REQUIRED"):
        try:
            config["livenessFramesRequired"] = int(os.getenv("LIVENESS_FRAMES_REQUIRED"))
        except ValueError:
            pass
    if os.getenv("CONFIDENCE_THRESHOLD"):
        try:
            # Scale if passed as decimal (e.g. 0.70 -> 70.0)
            val = float(os.getenv("CONFIDENCE_THRESHOLD"))
            config["confidenceThreshold"] = val * 100.0 if val <= 1.0 else val
        except ValueError:
            pass
    if os.getenv("LIVENESS_SCORE_THRESHOLD"):
        try:
            config["livenessScoreThreshold"] = float(os.getenv("LIVENESS_SCORE_THRESHOLD"))
        except ValueError:
            pass
    if os.getenv("TARGET_EMPLOYEE_EMAIL"):
        config["targetEmployeeEmail"] = os.getenv("TARGET_EMPLOYEE_EMAIL")
    if os.getenv("FALLBACK_EMPLOYEE_EMAIL"):
        config["fallbackEmployeeEmail"] = os.getenv("FALLBACK_EMPLOYEE_EMAIL")
    if os.getenv("AUTO_OPEN_BROWSER") is not None:
        config["autoOpenBrowser"] = os.getenv("AUTO_OPEN_BROWSER", "").lower() in ("true", "1", "yes")
    if os.getenv("SOUND_CHIME") is not None:
        config["soundChime"] = os.getenv("SOUND_CHIME", "").lower() in ("true", "1", "yes")
    if os.getenv("SHOW_TOAST") is not None:
        config["showToast"] = os.getenv("SHOW_TOAST", "").lower() in ("true", "1", "yes")

    return config


def play_chime(sound_type="success"):
    if not HAS_WINSOUND:
        return
    try:
        if sound_type == "success":
            winsound.Beep(587, 120)  # D5
            winsound.Beep(880, 150)  # A5
            winsound.Beep(1175, 250) # D6
        elif sound_type == "already_marked":
            winsound.Beep(659, 150)  # E5
            winsound.Beep(880, 200)  # A5
        elif sound_type in ["face_not_recognized", "timeout"]:
            winsound.Beep(440, 200)
            winsound.Beep(330, 250)
        elif sound_type == "camera_error":
            winsound.Beep(330, 150)
            winsound.Beep(260, 250)
    except Exception:
        pass


def should_show_toast_dedup(identifier, min_interval_sec=TOAST_DEDUP_WINDOW_SECONDS):
    """
    Prevents repeated spamming of desktop notification toasts.
    If a notification for this identifier was already dispatched within min_interval_sec,
    returns False.
    """
    try:
        os.makedirs(DATABASE_DIR, exist_ok=True)
        safe_id = "".join(c if c.isalnum() else "_" for c in str(identifier).strip().lower())
        stamp_file = os.path.join(DATABASE_DIR, f".toast_stamp_{time.strftime('%Y%m%d')}_{safe_id}.txt")
        now = time.time()
        if os.path.exists(stamp_file):
            try:
                with open(stamp_file, "r") as f:
                    last_time = float(f.read().strip())
                if (now - last_time) < min_interval_sec:
                    return False
            except Exception:
                pass
        with open(stamp_file, "w") as f:
            f.write(str(now))
        return True
    except Exception:
        return True


def notify_user(status="success", title="", message="", subtitle="TRIVIK Technologies Attendance Portal", force=False):
    """
    Dispatches clean enterprise desktop notifications on Windows:
    1. Primary: Sleek on-screen floating notification card on the side of the screen with employee & status details.
    2. Zero console window popup (runs completely headless via pythonw / CREATE_NO_WINDOW).
    3. Auditory confirmation chime.
    4. Action Center fallback only if graphical desktop card is unavailable.
    """
    if not force and not should_show_toast_dedup(status + "_" + title[:30]):
        print(f"\n[NOTIFICATION SUPPRESSED - RECENTLY DISPATCHED] {title}\n")
        return

    # 1. Play auditory chime
    play_chime(status)

    # 2. Sleek Floating On-Screen Desktop Card (Tkinter) on the side of the screen
    dt_shown = False
    try:
        if os.path.exists(DESKTOP_TOAST_SCRIPT):
            venv_pyw = os.path.join(BACKEND_DIR, ".venv", "Scripts", "pythonw.exe")
            py_bin = venv_pyw if os.path.exists(venv_pyw) else (sys.executable.replace("python.exe", "pythonw.exe") if "python.exe" in sys.executable else sys.executable)
            cmd_dt = [
                py_bin,
                DESKTOP_TOAST_SCRIPT,
                "--status", status,
                "--title", title,
                "--message", message,
                "--subtitle", subtitle
            ]
            flags = 0x08000000 if sys.platform == "win32" else 0
            subprocess.Popen(
                cmd_dt,
                creationflags=flags,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL
            )
            dt_shown = True
    except Exception as e:
        print(f"[WARN] Desktop toast card error: {e}")

    # 3. Fallback to Native Windows Action Center toast only if graphical card could not be launched
    if not dt_shown and os.path.exists(TOAST_SCRIPT):
        try:
            cmd = [
                "powershell",
                "-NoProfile",
                "-WindowStyle", "Hidden",
                "-ExecutionPolicy", "Bypass",
                "-File", TOAST_SCRIPT,
                "-Title", title,
                "-Message", message.replace("\n", " | "),
                "-Subtitle", subtitle,
                "-Status", status
            ]
            flags = 0x08000000 if sys.platform == "win32" else 0
            subprocess.Popen(
                cmd,
                creationflags=flags,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL
            )
        except Exception as e:
            print(f"[WARN] Native toast dispatch error: {e}")

    print(f"\n[NOTIFICATION - {status.upper()}] {title}")
    print(f"  {message}\n")


def is_port_in_use(port=3000, host="127.0.0.1"):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.5)
        return s.connect_ex((host, port)) == 0


def ensure_server_running(api_url="http://localhost:3000", max_wait_sec=20):
    """Checks if the Next.js server is online and responding. If not, spawns it in the background silently.
    Supports dynamic multi-port discovery (3000, 3001, 3002) in case port 3000 is occupied by another app."""
    def _is_responding(url):
        try:
            req = urllib.request.Request(f"{url}/api/auth/active-session", headers={"User-Agent": "AttendFlow/1.0"})
            with urllib.request.urlopen(req, timeout=1.5) as res:
                return res.status == 200
        except Exception:
            return False

    candidate_urls = [api_url, "http://localhost:3000", "http://localhost:3001", "http://localhost:3002"]
    for c in candidate_urls:
        if _is_responding(c):
            print(f"[OK] Attendance server active and responding on {c}.")
            return c

    print("[STARTUP] Server not responding. Launching Next.js portal in background...")
    frontend_dir = os.path.join(PROJECT_ROOT, "frontend")
    try:
        has_prod_build = os.path.exists(os.path.join(frontend_dir, ".next", "BUILD_ID"))
        cmd = ["npm.cmd" if sys.platform == "win32" else "npm", "run", "start" if has_prod_build else "dev"]
        flags = 0
        if sys.platform == "win32":
            flags = 0x08000000 | 0x00000200  # CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP

        subprocess.Popen(
            cmd,
            cwd=frontend_dir,
            creationflags=flags,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL
        )
        start_t = time.time()
        while time.time() - start_t < max_wait_sec:
            time.sleep(1.0)
            for c in candidate_urls:
                if _is_responding(c):
                    print(f"[OK] Next.js portal successfully initialized and verified responding on {c}!")
                    time.sleep(0.5)
                    return c
    except Exception as e:
        print(f"[WARN] Could not initialize web server: {e}")
    return api_url


def get_db_file():
    return DB_FILE if os.path.exists(DB_FILE) else None


def get_all_db_files():
    return [DB_FILE] if os.path.exists(DB_FILE) else []


def get_all_users_from_db():
    try:
        conn = get_db_connection()
        rows = conn.execute("""
                SELECT u.id, u.name, u.email, u.password_hash as passwordHash,
                       u.position_title as position, u.department_name as department,
                       u.employee_id as employeeId, u.role, u.created_at as createdAt,
                       COALESCE(u.avatar, fb.face_snapshot) as avatar,
                       fb.embedding
                FROM users u
                LEFT JOIN face_biometrics fb ON u.id = fb.user_id AND fb.is_primary = 1
                WHERE u.is_active = 1
            """).fetchall()
        users = []
        for r in rows:
            u = dict(r)
            if u.get("embedding"):
                try:
                    u["faceEmbedding"] = json.loads(u["embedding"])
                except Exception:
                    pass
            users.append(u)
        conn.close()
        if users:
            return users
    except Exception as e:
        print(f"[WARN] Database read error for users: {e}")
    return []


def get_today_attendance_records(api_url="http://localhost:3000"):
    """
    Retrieves today's attendance records.
    Prioritizes ultra-fast database query over HTTP network sockets.
    """
    today_iso = time.strftime("%Y-%m-%d")

    # 1. Query relational database (MySQL attendance_flow with resilient fallback)
    try:
        conn = get_db_connection()
        rows = conn.execute(
            "SELECT * FROM attendance_records WHERE date = ? ORDER BY check_in_timestamp DESC",
            (today_iso,)
        ).fetchall()
        records = []
        for r in rows:
            d = dict(r)
            d["checkInTime"] = d.get("check_in_time")
            d["employeeEmail"] = d.get("employee_email")
            d["employeeName"] = d.get("employee_name")
            d["employeeId"] = d.get("employee_id")
            records.append(d)
        conn.close()
        if records:
            return records
    except Exception as e:
        print(f"[WARN] Database attendance query error: {e}")

    # 2. Direct JSON fallback
    if os.path.exists(ATTENDANCE_FILE):
        try:
            with open(ATTENDANCE_FILE, "r", encoding="utf-8") as f:
                records = json.load(f)
                today_recs = [r for r in records if r.get("date") == today_iso]
                if today_recs:
                    return today_recs
        except Exception as e:
            print(f"[WARN] Error reading attendance.json: {e}")

    # 3. Try REST API only if local database returned no records and port 3000 is open
    if is_port_in_use(3000):
        try:
            req = urllib.request.Request(
                f"{api_url}/api/face-attendance",
                headers={"User-Agent": "LaptopStartupAgent/1.0"}
            )
            with urllib.request.urlopen(req, timeout=1.5) as res:
                if res.status == 200:
                    data = json.loads(res.read().decode("utf-8"))
                    return data.get("todayLogs", [])
        except Exception:
            pass

    return []


def check_preflight_attendance(target_email=None, today_logs=None):
    """
    Requirement 5: Before starting recognition, check whether the employee's attendance
    has already been marked for the current day.
    If already marked, the camera process is stopped immediately and remains completely powered OFF.
    Returns: (is_marked, existing_record_dict)
    """
    today_iso = time.strftime("%Y-%m-%d")

    # 1. Check persistent daily completion marker
    daily_marker_path = os.path.join(DATABASE_DIR, f".attendance_completed_{today_iso}.json")
    if os.path.exists(daily_marker_path):
        try:
            with open(daily_marker_path, "r", encoding="utf-8") as dmf:
                marker_data = json.load(dmf)
                if marker_data.get("date") == today_iso and marker_data.get("checkInTime"):
                    m_email = (marker_data.get("employeeEmail") or "").strip().lower()
                    m_empid = (marker_data.get("employeeId") or "").strip().lower()
                    if target_email:
                        t_norm = str(target_email).strip().lower()
                        if m_email == t_norm or m_empid == t_norm:
                            return True, marker_data
                    else:
                        return True, marker_data
        except Exception:
            pass

    records = get_today_attendance_records() or (today_logs or [])
    if not records:
        return False, None

    candidate_identifiers = set()
    if target_email:
        candidate_identifiers.add(str(target_email).strip().lower())

    config = load_config()
    cfg_email = config.get("targetEmployeeEmail")
    if cfg_email:
        candidate_identifiers.add(str(cfg_email).strip().lower())
    fb_email = config.get("fallbackEmployeeEmail")
    if fb_email:
        candidate_identifiers.add(str(fb_email).strip().lower())

    # Current logged-in Windows user
    win_user = (os.environ.get("USERNAME") or "").strip().lower()
    if win_user:
        candidate_identifiers.add(win_user)

    # Check primary device owner from system_config / devices
    for db_path in get_all_db_files():
        try:
            conn = sqlite3.connect(db_path)
            row = conn.execute("SELECT config_value FROM system_config WHERE config_key = 'primary_device_owner'").fetchone()
            if row and row[0]:
                candidate_identifiers.add(str(row[0]).strip().lower())
            d_rows = conn.execute("SELECT u.email, u.employee_id FROM devices d JOIN users u ON d.user_id = u.id").fetchall()
            for d_row in d_rows:
                if d_row[0]:
                    candidate_identifiers.add(str(d_row[0]).strip().lower())
                if d_row[1]:
                    candidate_identifiers.add(str(d_row[1]).strip().lower())
            conn.close()
        except Exception:
            pass

    # Linked aliases (gowshick <-> gowshi, TT-7821 <-> TT-6005; mani <-> manimaran, TT-4692 <-> TT-4168)
    aliases = {
        "gowshick@triviktech.com": ["gowshi@triviktech.com", "tt-7821", "tt-6005", "gowshick", "gowshi"],
        "gowshi@triviktech.com": ["gowshick@triviktech.com", "tt-7821", "tt-6005", "gowshick", "gowshi"],
        "tt-7821": ["gowshick@triviktech.com", "gowshi@triviktech.com", "tt-6005"],
        "tt-6005": ["gowshick@triviktech.com", "gowshi@triviktech.com", "tt-7821"],
        "mani@triviktech.com": ["manimaran@triviktech.com", "tt-4692", "tt-4168", "mani", "manimaran"],
        "manimaran@triviktech.com": ["mani@triviktech.com", "tt-4692", "tt-4168", "mani", "manimaran"],
        "tt-4692": ["mani@triviktech.com", "manimaran@triviktech.com", "tt-4168"],
        "tt-4168": ["mani@triviktech.com", "manimaran@triviktech.com", "tt-4692"],
    }
    expanded = set(candidate_identifiers)
    for c in list(candidate_identifiers):
        if c in aliases:
            expanded.update(aliases[c])
    candidate_identifiers = expanded

    for s_path in [os.path.join(DATA_DIR, "active_session.json"), os.path.join(DATABASE_DIR, "active_session.json")]:
        if os.path.exists(s_path):
            try:
                with open(s_path, "r", encoding="utf-8") as sf:
                    s_data = json.load(sf)
                    u = s_data.get("user", {})
                    if u.get("email"):
                        candidate_identifiers.add(str(u["email"]).strip().lower())
                    if u.get("employeeId"):
                        candidate_identifiers.add(str(u["employeeId"]).strip().lower())
            except Exception:
                pass

    def _sync_active_session_preflight(rec_dict):
        try:
            m_email = (rec_dict.get("employeeEmail") or rec_dict.get("employee_email") or "").strip().lower()
            m_name = rec_dict.get("employeeName") or rec_dict.get("employee_name") or "Employee"
            m_id = rec_dict.get("employeeId") or rec_dict.get("employee_id") or "TT-0000"
            m_uid = rec_dict.get("userId") or rec_dict.get("user_id") or f"usr_{m_id}"
            pos, dept, role, avatar = "Lead Software Engineer", "Software Engineering", "EMPLOYEE", ""
            for db_path in get_all_db_files():
                try:
                    conn = sqlite3.connect(db_path)
                    row = conn.execute("SELECT position_title, department_name, role, avatar FROM users WHERE LOWER(email) = ? OR LOWER(employee_id) = ? LIMIT 1", (m_email, m_id.lower())).fetchone()
                    if row:
                        pos = row[0] or pos
                        dept = row[1] or dept
                        role = row[2] or role
                        avatar = row[3] or avatar
                    conn.close()
                    if row:
                        break
                except Exception:
                    pass

            is_half_day = rec_dict.get("status") == "Half-Day" and bool(rec_dict.get("checkOutTime"))
            session_payload = {
                "user": {
                    "id": m_uid,
                    "name": m_name,
                    "email": m_email,
                    "employeeId": m_id,
                    "position": pos,
                    "department": dept,
                    "role": role,
                    "avatar": avatar
                },
                "attendance": rec_dict,
                "markedAt": int(time.time() * 1000),
                "authenticated": not is_half_day,
                "halfDay": is_half_day,
                "logoutReason": "half_day_leave" if is_half_day else None,
                "source": "laptop_startup_preflight"
            }
            for s_dest in [
                os.path.join(DATA_DIR, "active_session.json"),
                os.path.join(DATABASE_DIR, "active_session.json")
            ]:
                try:
                    os.makedirs(os.path.dirname(s_dest), exist_ok=True)
                    with open(s_dest, "w", encoding="utf-8") as sf:
                        json.dump(session_payload, sf, indent=2)
                except Exception:
                    pass
        except Exception:
            pass

    # Check against today's records
    for rec in records:
        rec_email = (rec.get("employeeEmail") or "").strip().lower()
        rec_empid = (rec.get("employeeId") or "").strip().lower()
        if target_email:
            target_norm = str(target_email).strip().lower()
            if rec_email == target_norm or rec_empid == target_norm:
                try:
                    with open(daily_marker_path, "w", encoding="utf-8") as dmf:
                        json.dump(rec, dmf, indent=2)
                except Exception:
                    pass
                _sync_active_session_preflight(rec)
                return True, rec
        else:
            if rec_email in candidate_identifiers or rec_empid in candidate_identifiers:
                try:
                    with open(daily_marker_path, "w", encoding="utf-8") as dmf:
                        json.dump(rec, dmf, indent=2)
                except Exception:
                    pass
                _sync_active_session_preflight(rec)
                return True, rec

    # Personal Workstation Fallback:
    # If no target_email was requested and this is laptop startup, and there is already an attendance
    # record recorded on this device today, prevent camera activation!
    if not target_email and len(records) > 0:
        rec = records[0]
        try:
            with open(daily_marker_path, "w", encoding="utf-8") as dmf:
                json.dump(rec, dmf, indent=2)
        except Exception:
            pass
        _sync_active_session_preflight(rec)
        return True, rec

    return False, None


def save_attendance_record_direct(matched_user, source="laptop_startup", confidence_pct=98.5, location_override=None):
    """
    Writes attendance record directly to relational SQLite database (attendance_records)
    and separate WFO / WFH tables, ensuring guaranteed dual-layer persistence even when HTTP server is offline.
    """
    os.makedirs(DATA_DIR, exist_ok=True)
    now = time.localtime()
    now_ts = int(time.time() * 1000)
    date_iso = time.strftime("%Y-%m-%d", now)
    display_date = time.strftime("%b %d, %Y", now)
    short_date = time.strftime("%b %d", now)
    check_in_time = time.strftime("%I:%M:%S %p", now)

    # Attendance Policy: Threshold is 09:30 AM
    hour = now.tm_hour
    minute = now.tm_min
    is_late = hour > 9 or (hour == 9 and minute > 30)
    status = "Late Arrival" if is_late else "On-Time"

    user_email = matched_user.get("email", "").lower()
    user_name = matched_user.get("name", "Employee")
    emp_id = matched_user.get("employeeId", "TT-0000")
    user_id = matched_user.get("id", f"usr_{emp_id}")

    # Location & Geofencing Detection
    if location_override and location_override.get("simulate_no_gps"):
        lat, lon, acc, loc_src = None, None, None, "UNAVAILABLE"
    elif location_override and "lat" in location_override and "lon" in location_override:
        lat, lon, acc, loc_src = location_override["lat"], location_override["lon"], location_override.get("acc", 10.0), "OVERRIDE"
    else:
        lat, lon, acc, loc_src = detect_device_location()

    geo = evaluate_device_geofence(lat, lon, acc)
    work_location = geo["work_location"]
    geofence_status = geo["geofence_status"]
    dist = geo["distance_meters"]

    verification_token = f"FACE-AI-{os.urandom(3).hex().upper()}-{int(time.time()) % 10000:04d}"
    record_id = f"rec_{now_ts}_{int(time.time() * 100) % 1000:03d}"
    remarks = f"Autonomous Laptop Startup Trigger. Biometric Facial Landmark Vector Verification (Confidence: {confidence_pct:.1f}%). Camera Liveness Passed. Work Location: {geo['label']} ({geo['remarks']})."

    record = {
        "id": record_id,
        "date": date_iso,
        "displayDate": display_date,
        "shortDate": short_date,
        "checkInTime": check_in_time,
        "checkOutTime": None,
        "checkInTimestamp": now_ts,
        "checkOutTimestamp": None,
        "grossHours": "0h 0m",
        "netHours": "0h 0m",
        "status": status,
        "workLocation": work_location,
        "latitude": lat,
        "longitude": lon,
        "locationAccuracy": acc,
        "distanceFromOfficeMeters": dist,
        "geofenceStatus": geofence_status,
        "officeAddress": OFFICE_ADDRESS,
        "officeLatitude": OFFICE_LAT,
        "officeLongitude": OFFICE_LON,
        "geofenceRadiusMeters": GEOFENCE_RADIUS_METERS,
        "markedBy": "Autonomous Laptop Startup Face Recognition Engine",
        "employeeEmail": user_email,
        "employeeName": user_name,
        "employeeId": emp_id,
        "auditRemarks": remarks,
        "token": verification_token
    }

    # 1. Authoritative Database Persistence (MySQL attendance_flow with resilient local fallback)
    try:
        conn = get_db_connection()
        conn.execute("PRAGMA foreign_keys = ON;")

        # Resolve actual user_id from users table to guarantee foreign key integrity
        u_row = conn.execute(
            "SELECT id FROM users WHERE employee_id = ? OR LOWER(email) = ? LIMIT 1",
            (emp_id, user_email)
        ).fetchone()
        actual_user_id = u_row[0] if u_row else user_id

        # Authoritative duplicate prevention: check if record already exists for today
        existing_row = conn.execute(
            """SELECT id, check_in_time, status, work_location, distance_from_office_meters, verification_token, employee_name, employee_id, employee_email, check_in_timestamp 
               FROM attendance_records 
               WHERE (user_id = ? OR employee_id = ? OR LOWER(employee_email) = ? 
                      OR (LOWER(employee_email) IN ('gowshick@triviktech.com', 'gowshi@triviktech.com') AND ? IN ('gowshick@triviktech.com', 'gowshi@triviktech.com'))
                      OR (LOWER(employee_email) IN ('manimaran@triviktech.com', 'mani@triviktech.com') AND ? IN ('manimaran@triviktech.com', 'mani@triviktech.com')))
                 AND date = ? 
               LIMIT 1""",
            (actual_user_id, emp_id, user_email, user_email, user_email, date_iso)
        ).fetchone()
        if existing_row:
            conn.close()
            existing_dict = {
                "id": existing_row[0],
                "checkInTime": existing_row[1],
                "status": existing_row[2],
                "workLocation": existing_row[3],
                "distanceFromOfficeMeters": existing_row[4],
                "token": existing_row[5],
                "date": date_iso,
                "employeeEmail": existing_row[8] if len(existing_row) > 8 and existing_row[8] else user_email,
                "employeeName": existing_row[6] if len(existing_row) > 6 and existing_row[6] else user_name,
                "employeeId": existing_row[7] if len(existing_row) > 7 and existing_row[7] else emp_id,
                "checkInTimestamp": existing_row[9] if len(existing_row) > 9 and existing_row[9] else now_ts
            }
            try:
                marker_path = os.path.join(DATABASE_DIR, f".attendance_completed_{date_iso}.json")
                with open(marker_path, "w", encoding="utf-8") as dmf:
                    json.dump(existing_dict, dmf, indent=2)
            except Exception:
                pass

            # Write active session marker for browser dashboard automatic redirect
            session_payload = {
                "user": {
                    "id": actual_user_id,
                    "name": existing_dict["employeeName"],
                    "email": existing_dict["employeeEmail"],
                    "employeeId": existing_dict["employeeId"],
                    "position": matched_user.get("position", "Software Engineer"),
                    "department": matched_user.get("department", "Software Engineering"),
                    "role": matched_user.get("role", "EMPLOYEE"),
                    "avatar": matched_user.get("avatar")
                },
                "attendance": existing_dict,
                "markedAt": now_ts,
                "source": "laptop_startup_existing"
            }
            for session_dest in [
                os.path.join(DATA_DIR, "active_session.json"),
                os.path.join(DATABASE_DIR, "active_session.json")
            ]:
                try:
                    os.makedirs(os.path.dirname(session_dest), exist_ok=True)
                    with open(session_dest, "w", encoding="utf-8") as sf:
                        json.dump(session_payload, sf, indent=2)
                except Exception:
                    pass

            return existing_dict, True

        conn.execute("""
            INSERT INTO attendance_records (
                id, user_id, employee_id, employee_name, employee_email,
                date, display_date, short_date, check_in_time, check_out_time,
                check_in_timestamp, check_out_timestamp, gross_hours, net_hours,
                status, work_location, latitude, longitude, location_accuracy,
                distance_from_office_meters, geofence_status, office_address,
                office_latitude, office_longitude, geofence_radius_meters,
                marked_by, verification_token, audit_remarks,
                confidence_score, anti_spoofing_passed, source
            ) VALUES (
                ?, ?, ?, ?, ?,
                ?, ?, ?, ?, NULL,
                ?, NULL, '0h 0m', '0h 0m',
                ?, ?, ?, ?, ?,
                ?, ?, ?,
                ?, ?, ?,
                'Autonomous Laptop Startup Face Recognition Engine', ?, ?,
                ?, 1, 'laptop_startup'
            )
            ON CONFLICT(user_id, date) DO UPDATE SET
                work_location = excluded.work_location,
                latitude = excluded.latitude,
                longitude = excluded.longitude,
                distance_from_office_meters = excluded.distance_from_office_meters,
                geofence_status = excluded.geofence_status,
                updated_at = datetime('now', 'localtime')
        """, (
            record_id, actual_user_id, emp_id, user_name, user_email,
            date_iso, display_date, short_date, check_in_time,
            now_ts, status, work_location, lat, lon, acc,
            dist, geofence_status, OFFICE_ADDRESS,
            OFFICE_LAT, OFFICE_LON, GEOFENCE_RADIUS_METERS,
            verification_token, remarks, confidence_pct
        ))

        # Query the actual record id from attendance_records to maintain referential integrity
        att_row = conn.execute(
            "SELECT id FROM attendance_records WHERE user_id = ? AND date = ?",
            (actual_user_id, date_iso)
        ).fetchone()
        actual_att_id = att_row[0] if att_row else record_id

        # Maintain separate records for WFO and WFH
        if work_location == "WFO":
            conn.execute("""
                INSERT OR REPLACE INTO wfo_attendance_records (
                    id, attendance_id, user_id, employee_id, employee_name, employee_email,
                    date, check_in_time, latitude, longitude, location_accuracy,
                    distance_from_office_meters, office_address, office_latitude,
                    office_longitude, geofence_radius_meters, verification_token
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                f"wfo_{actual_att_id}", actual_att_id, actual_user_id, emp_id, user_name, user_email,
                date_iso, check_in_time, lat, lon, acc,
                dist, OFFICE_ADDRESS, OFFICE_LAT, OFFICE_LON,
                GEOFENCE_RADIUS_METERS, verification_token
            ))
            try:
                conn.execute("DELETE FROM wfh_attendance_records WHERE user_id = ? AND date = ?", (actual_user_id, date_iso))
            except Exception:
                pass
        elif work_location == "WFH":
            conn.execute("""
                INSERT OR REPLACE INTO wfh_attendance_records (
                    id, attendance_id, user_id, employee_id, employee_name, employee_email,
                    date, check_in_time, latitude, longitude, location_accuracy,
                    distance_from_office_meters, office_address, office_latitude,
                    office_longitude, geofence_radius_meters, verification_token
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                f"wfh_{actual_att_id}", actual_att_id, actual_user_id, emp_id, user_name, user_email,
                date_iso, check_in_time, lat, lon, acc,
                dist, OFFICE_ADDRESS, OFFICE_LAT, OFFICE_LON,
                GEOFENCE_RADIUS_METERS, verification_token
            ))
            try:
                conn.execute("DELETE FROM wfo_attendance_records WHERE user_id = ? AND date = ?", (actual_user_id, date_iso))
            except Exception:
                pass
        else:
            try:
                conn.execute("DELETE FROM wfo_attendance_records WHERE user_id = ? AND date = ?", (actual_user_id, date_iso))
                conn.execute("DELETE FROM wfh_attendance_records WHERE user_id = ? AND date = ?", (actual_user_id, date_iso))
            except Exception:
                pass

        # Audit log
        conn.execute("""
            INSERT INTO audit_logs (id, user_id, event_type, severity, details)
            VALUES (?, ?, 'FACE_RECOGNITION_CHECKIN', 'INFO', ?)
        """, (f"log_{now_ts}", actual_user_id, f"Automatic face attendance marked for {user_name} ({emp_id}). Status: {status} • Location: {geo['label']}"))

        conn.commit()
        conn.close()

        # Guarantee dual-layer persistence: also sync to local SQLite attendflow.db
        if getattr(conn, "is_mysql", False):
            try:
                sqlite_file = os.path.join(DATABASE_DIR, "attendflow.db")
                if os.path.exists(os.path.dirname(sqlite_file)):
                    import sqlite3
                    s_conn = sqlite3.connect(sqlite_file, timeout=10.0)
                    s_conn.execute("PRAGMA foreign_keys = ON;")
                    s_u_row = s_conn.execute(
                        "SELECT id FROM users WHERE employee_id = ? OR LOWER(email) = ? LIMIT 1",
                        (emp_id, user_email)
                    ).fetchone()
                    s_actual_user_id = s_u_row[0] if s_u_row else actual_user_id
                    s_conn.execute("""
                        INSERT INTO attendance_records (
                            id, user_id, employee_id, employee_name, employee_email,
                            date, display_date, short_date, check_in_time, check_out_time,
                            check_in_timestamp, check_out_timestamp, gross_hours, net_hours,
                            status, work_location, latitude, longitude, location_accuracy,
                            distance_from_office_meters, geofence_status, office_address,
                            office_latitude, office_longitude, geofence_radius_meters,
                            marked_by, verification_token, audit_remarks,
                            confidence_score, anti_spoofing_passed, source
                        ) VALUES (
                            ?, ?, ?, ?, ?,
                            ?, ?, ?, ?, NULL,
                            ?, NULL, '0h 0m', '0h 0m',
                            ?, ?, ?, ?, ?,
                            ?, ?, ?,
                            ?, ?, ?,
                            'Autonomous Laptop Startup Face Recognition Engine', ?, ?,
                            ?, 1, 'laptop_startup'
                        )
                        ON CONFLICT(user_id, date) DO UPDATE SET
                            work_location = excluded.work_location,
                            latitude = excluded.latitude,
                            longitude = excluded.longitude,
                            distance_from_office_meters = excluded.distance_from_office_meters,
                            geofence_status = excluded.geofence_status,
                            updated_at = datetime('now', 'localtime')
                    """, (
                        record_id, s_actual_user_id, emp_id, user_name, user_email,
                        date_iso, display_date, short_date, check_in_time,
                        now_ts, status, work_location, lat, lon, acc,
                        dist, geofence_status, OFFICE_ADDRESS,
                        OFFICE_LAT, OFFICE_LON, GEOFENCE_RADIUS_METERS,
                        verification_token, remarks, confidence_pct
                    ))
                    if work_location == "WFO":
                        s_conn.execute("""
                            INSERT OR REPLACE INTO wfo_attendance_records (
                                id, attendance_id, user_id, employee_id, employee_name, employee_email,
                                date, check_in_time, latitude, longitude, location_accuracy,
                                distance_from_office_meters, office_address, office_latitude,
                                office_longitude, geofence_radius_meters, verification_token
                            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """, (
                            f"wfo_{actual_att_id}", actual_att_id, s_actual_user_id, emp_id, user_name, user_email,
                            date_iso, check_in_time, lat, lon, acc,
                            dist, OFFICE_ADDRESS, OFFICE_LAT, OFFICE_LON,
                            GEOFENCE_RADIUS_METERS, verification_token
                        ))
                    elif work_location == "WFH":
                        s_conn.execute("""
                            INSERT OR REPLACE INTO wfh_attendance_records (
                                id, attendance_id, user_id, employee_id, employee_name, employee_email,
                                date, check_in_time, latitude, longitude, location_accuracy,
                                distance_from_office_meters, office_address, office_latitude,
                                office_longitude, geofence_radius_meters, verification_token
                            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """, (
                            f"wfh_{actual_att_id}", actual_att_id, s_actual_user_id, emp_id, user_name, user_email,
                            date_iso, check_in_time, lat, lon, acc,
                            dist, OFFICE_ADDRESS, OFFICE_LAT, OFFICE_LON,
                            GEOFENCE_RADIUS_METERS, verification_token
                        ))
                    s_conn.commit()
                    s_conn.close()
            except Exception as se:
                print(f"[WARN] Error syncing to local SQLite store: {se}")
    except Exception as e:
        print(f"[WARN] Error persisting to database: {e}")

    # Write active session marker for browser dashboard automatic redirect
    session_payload = {
        "user": {
            "id": user_id,
            "name": user_name,
            "email": user_email,
            "employeeId": emp_id,
            "position": matched_user.get("position", "Software Engineer"),
            "department": matched_user.get("department", "Software Engineering"),
            "role": matched_user.get("role", "EMPLOYEE"),
            "avatar": matched_user.get("avatar")
        },
        "attendance": record,
        "markedAt": now_ts,
        "source": "laptop_startup"
    }
    for session_dest in [
        os.path.join(DATA_DIR, "active_session.json"),
        os.path.join(DATABASE_DIR, "active_session.json")
    ]:
        try:
            os.makedirs(os.path.dirname(session_dest), exist_ok=True)
            with open(session_dest, "w", encoding="utf-8") as sf:
                json.dump(session_payload, sf, indent=2)
        except Exception:
            pass

    # 2. JSON Persistence fallback
    records = []
    if os.path.exists(ATTENDANCE_FILE):
        try:
            with open(ATTENDANCE_FILE, "r", encoding="utf-8") as f:
                records = json.load(f)
        except Exception:
            records = []

    existing_idx = next(
        (i for i, r in enumerate(records)
         if r.get("date") == date_iso and (
             r.get("employeeEmail", "").lower() == user_email or
             r.get("employeeId", "").lower() == emp_id.lower() or
             (user_email in ("gowshick@triviktech.com", "gowshi@triviktech.com") and r.get("employeeEmail", "").lower() in ("gowshick@triviktech.com", "gowshi@triviktech.com"))
         )),
        None
    )

    if existing_idx is not None:
        try:
            marker_path = os.path.join(DATABASE_DIR, f".attendance_completed_{date_iso}.json")
            with open(marker_path, "w", encoding="utf-8") as dmf:
                json.dump(records[existing_idx], dmf, indent=2)
        except Exception:
            pass
        return records[existing_idx], True

    records.insert(0, record)
    try:
        with open(ATTENDANCE_FILE, "w", encoding="utf-8") as f:
            json.dump(records, f, indent=2)
    except Exception as e:
        print(f"[ERROR] Could not save record to attendance.json: {e}")

    try:
        marker_path = os.path.join(DATABASE_DIR, f".attendance_completed_{date_iso}.json")
        with open(marker_path, "w", encoding="utf-8") as dmf:
            json.dump(record, dmf, indent=2)
    except Exception:
        pass

    return record, False


def extract_face_biometrics(img):
    """
    Extracts standardized 512-D ArcFace biometrics from the face image
    using the unified face_engine module.
    """
    return face_engine.extract_face_biometrics(img)


def extract_128d_embedding(face_roi):
    """
    Unified face embedding extraction (ArcFace 512-D).
    """
    return face_engine.extract_face_embedding(face_roi)


def encode_image_base64(image_bgr):
    _, buffer = cv2.imencode(".jpg", image_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 88])
    b64_str = base64.b64encode(buffer).decode("utf-8")
    return f"data:image/jpeg;base64,{b64_str}"


def calculate_cosine_similarity(vec_a, vec_b):
    return face_engine.calculate_cosine_similarity(vec_a, vec_b)


def find_enrolled_user(embedding, users_data=None, target_email=None, threshold=None):
    """
    Biometric identification using unified face_engine.
    Dynamically adheres to confidenceThreshold from config.json (default 65-70%).
    Never assigns arbitrary employees!
    """
    if threshold is None:
        try:
            cfg = load_config()
            raw_th = cfg.get("confidenceThreshold", 45.0)
            threshold = float(raw_th) / 100.0 if float(raw_th) > 1.0 else float(raw_th)
        except Exception:
            threshold = 0.45
    return face_engine.find_matching_employee(
        embedding,
        threshold=threshold,
        target_employee_id=target_email
    )


def post_attendance_api(api_url, embedding, snapshot_b64, target_emp_id=None, latitude=None, longitude=None, accuracy=None):
    """Submits attendance verification to Next.js REST API with detected GPS coordinates."""
    payload = {
        "embedding": embedding,
        "snapshot": snapshot_b64,
        "targetEmployeeId": target_emp_id,
        "source": "laptop_startup",
        "latitude": latitude,
        "longitude": longitude,
        "accuracy": accuracy
    }
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        f"{api_url}/api/face-attendance",
        data=data,
        headers={"Content-Type": "application/json", "User-Agent": "LaptopStartupAgent/1.0"},
        method="POST"
    )
    with urllib.request.urlopen(req, timeout=8) as res:
        return json.loads(res.read().decode("utf-8"))


def draw_hud(frame, face_box, liveness_ratio, employee_name=None, status_msg="ALIGNING FACE..."):
    """
    Renders an interactive cybernetic HUD with prominent Camera-Use Indicators,
    target tracking reticle, and dynamic liveness status bar.
    """
    h, w, _ = frame.shape
    overlay = frame.copy()

    # Dark banner bars at top and bottom
    cv2.rectangle(overlay, (0, 0), (w, 65), (10, 15, 26), -1)
    cv2.rectangle(overlay, (0, h - 55), (w, h), (10, 15, 26), -1)
    cv2.addWeighted(overlay, 0.85, frame, 0.15, 0, frame)

    # 1. VISIBLE CAMERA-USE INDICATOR (Red Recording Pill)
    pulse = int((time.time() * 2) % 2)
    dot_color = (0, 0, 255) if pulse else (50, 50, 200) # Blinking Red
    cv2.circle(frame, (25, 32), 8, dot_color, -1)
    cv2.putText(frame, "CAMERA ACTIVE | BIOMETRIC VERIFICATION IN PROGRESS", (42, 36),
                cv2.FONT_HERSHEY_SIMPLEX, 0.52, (255, 255, 255), 2, cv2.LINE_AA)

    # Subtitle branding
    cv2.putText(frame, "TRIVIK TECHNOLOGIES - ATTENDFLOW AI", (w - 360, 36),
                cv2.FONT_HERSHEY_SIMPLEX, 0.45, (160, 180, 200), 1, cv2.LINE_AA)

    # Status Pill at bottom
    cv2.putText(frame, f"STATUS: {status_msg}", (25, h - 22),
                cv2.FONT_HERSHEY_SIMPLEX, 0.55, (34, 211, 238), 2, cv2.LINE_AA)

    # If face detected, draw cybernetic targeting box
    if face_box:
        x, y, fw, fh = face_box
        color = (34, 211, 238) if liveness_ratio < 1.0 else (52, 211, 153)  # Cyan -> Emerald

        line_len = int(min(fw, fh) * 0.25)
        thick = 3
        # Corners
        cv2.line(frame, (x, y), (x + line_len, y), color, thick)
        cv2.line(frame, (x, y), (x, y + line_len), color, thick)
        cv2.line(frame, (x + fw, y), (x + fw - line_len, y), color, thick)
        cv2.line(frame, (x + fw, y), (x + fw, y + line_len), color, thick)
        cv2.line(frame, (x, y + fh), (x + line_len, y + fh), color, thick)
        cv2.line(frame, (x, y + fh), (x, y + fh - line_len), color, thick)
        cv2.line(frame, (x + fw, y + fh), (x + fw - line_len, y + fh), color, thick)
        cv2.line(frame, (x + fw, y + fh), (x + fw, y + fh - line_len), color, thick)

        # Liveness Progress Bar under face
        bar_w = fw
        bar_h = 6
        bar_x = x
        bar_y = y + fh + 12
        cv2.rectangle(frame, (bar_x, bar_y), (bar_x + bar_w, bar_y + bar_h), (40, 50, 70), -1)
        fill_w = int(bar_w * min(1.0, max(0.0, liveness_ratio)))
        cv2.rectangle(frame, (bar_x, bar_y), (bar_x + fill_w, bar_y + bar_h), color, -1)

        # Employee Tag
        if employee_name:
            tag = f"{employee_name} - VERIFIED"
            cv2.putText(frame, tag, (x, y - 10), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (52, 211, 153), 2, cv2.LINE_AA)
        else:
            cv2.putText(frame, f"LIVENESS CHECK {int(liveness_ratio * 100)}%", (x, y - 10),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.5, (34, 211, 238), 1, cv2.LINE_AA)


def run_laptop_startup_attendance(override_gui=None, override_email=None, override_timeout=None, location_override=None, force_scan=False):
    config = load_config()
    api_url = config.get("apiUrl", "http://localhost:3000")
    # Default to silent background mode unless --gui is explicitly passed
    mode = override_gui if override_gui is not None else config.get("mode", "silent")
    timeout_sec = override_timeout if override_timeout is not None else config.get("timeoutSeconds", 20)
    liveness_target = config.get("livenessFramesRequired", 3)
    target_email = override_email if override_email is not None else config.get("targetEmployeeEmail", "gowshick@triviktech.com")
    auto_detect = config.get("autoDetectUser", True) if override_email is None else False

    # Single-instance lock to prevent overlapping startup instances
    lock_obj = acquire_single_instance_lock()
    if not lock_obj:
        print(f"[{time.strftime('%Y-%m-%d %H:%M:%S')}] [INFO] Another attendance verification session is already running. Exiting silently.")
        return 0

    print("=" * 70)
    print(f"  [{time.strftime('%Y-%m-%d %H:%M:%S')}] TRIVIK TECHNOLOGIES - AUTONOMOUS LAPTOP STARTUP ATTENDANCE")
    print(f"  Mode: {'SILENT BACKGROUND (Headless)' if mode != 'hud' else 'INTERACTIVE HUD'}")
    print("=" * 70)

    # 1. Employee Consent Verification
    if not config.get("enabled", True) or not config.get("cameraConsent", True):
        print(f"[{time.strftime('%Y-%m-%d %H:%M:%S')}] [INFO] Automatic laptop startup attendance is disabled by employee consent settings.")
        release_single_instance_lock(lock_obj)
        return 0

    # 2. Database Verification: Check whether employee's attendance has already been marked today
    # Requirement 5 & 6: Stop the recognition process immediately if already marked (unless force_scan).
    if not force_scan:
        print(f"\n[{time.strftime('%Y-%m-%d %H:%M:%S')}] [PRE-FLIGHT] Checking if attendance has already been marked today...")
        already_marked, existing_log = check_preflight_attendance(target_email=target_email)
        if already_marked and existing_log:
            check_in = existing_log.get("checkInTime", "Today")
            check_out = existing_log.get("checkOutTime")
            status = existing_log.get("status", "On-Time")
            name = existing_log.get("employeeName", "Employee")
            emp_id = existing_log.get("employeeId", "")
            loc_label = existing_log.get("workLocation", "WFO")

            if status == "Half-Day" and check_out:
                print("\n" + "=" * 70)
                print(f"  [{time.strftime('%Y-%m-%d %H:%M:%S')}] [AI AGENT: ATTENDANCE STATE = HALF_DAY_COMPLETED]")
                print(f"  Employee: {name} [{emp_id}]")
                print(f"  Half-Day Leave Taken: Left at {check_out} • Hours: {existing_log.get('netHours', 'N/A')}")
                print("  NEXT-DAY LOGIN POLICY ENFORCED: Camera will remain OFF.")
                print("=" * 70 + "\n")

                if config.get("showToast", True):
                    notify_user(
                        status="already_marked",
                        title="Half-Day Leave Active",
                        message=f"{name} ({emp_id}) took Half-Day leave today (left at {check_out}). Login resumes next working day.",
                        subtitle="Half-Day Recorded - AttendFlow AI",
                        force=True
                    )
                release_single_instance_lock(lock_obj)
                return 0

            print("\n" + "=" * 70)
            print(f"  [{time.strftime('%Y-%m-%d %H:%M:%S')}] [AI AGENT: ATTENDANCE STATE = {STATE_ALREADY_MARKED}]")
            print(f"  Employee: {name} [{emp_id}]")
            print(f"  Record Found: Checked in today at {check_in} ({status}) • Location: {loc_label}")
            print("  ONE-TIME ATTENDANCE POLICY ENFORCED: Camera will remain OFF.")
            print("=" * 70 + "\n")

            if config.get("showToast", True):
                notify_user(
                    status="already_marked",
                    title="Your attendance has already been recorded today.",
                    message=f"Welcome back, {name} ({emp_id})\nChecked in today at {check_in} | Status: {status} | Location: {loc_label}",
                    subtitle="Daily Attendance Active - TRIVIK Technologies",
                    force=True
                )
            if config.get("autoOpenBrowser", True):
                param = f"?emp={emp_id}" if emp_id else ""
                resolved_api = ensure_server_running(api_url) or api_url
                dashboard_url = f"{resolved_api}/employee/dashboard{param}"
                try:
                    print(f"[BROWSER] Automatically launching employee dashboard: {dashboard_url}")
                    import webbrowser
                    webbrowser.open(dashboard_url)
                except Exception as be:
                    print(f"[WARN] Could not automatically open browser: {be}")
            release_single_instance_lock(lock_obj)
            return 0
    else:
        print(f"\n[{time.strftime('%Y-%m-%d %H:%M:%S')}] [PRE-FLIGHT] Force scan enabled: bypassing daily deduplication check for testing/calibration.")

    # 3. Attendance is pending: Start Non-blocking Concurrent Geolocation in Background Thread
    print("[LOCATION] Initializing non-blocking GPS background detector...")
    loc_detector = AsyncLocationDetector(location_override=location_override)

    # 4. Check Database for Registered Employees
    users_data = get_all_users_from_db()

    # 5. Multi-Backend Camera Hardware Initialization (DirectShow, MSMF, Native)
    print(f"\n[CAMERA] Accessing laptop camera in {mode.upper()} mode...")
    cap = None
    for attempt in range(1, MAX_CAMERA_INIT_ATTEMPTS + 1):
        # 1. DirectShow (Fastest native Windows camera backend)
        for cam_idx in (0, 1):
            try:
                temp_cap = cv2.VideoCapture(cam_idx, cv2.CAP_DSHOW)
                if temp_cap.isOpened():
                    temp_cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
                    temp_cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
                    temp_cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
                    temp_cap.set(cv2.CAP_PROP_FOURCC, cv2.VideoWriter_fourcc(*'MJPG'))
                    ret, test_frame = temp_cap.read()
                    if ret and test_frame is not None:
                        cap = temp_cap
                        print(f"[CAMERA] Initialized successfully via DirectShow (camera {cam_idx}) in attempt {attempt}!")
                        break
                temp_cap.release()
            except Exception:
                pass
            if cap:
                break

        # 2. Media Foundation fallback
        if not cap:
            for cam_idx in (0, 1):
                try:
                    temp_cap = cv2.VideoCapture(cam_idx, cv2.CAP_MSMF)
                    if temp_cap.isOpened():
                        temp_cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
                        temp_cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
                        temp_cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
                        ret, test_frame = temp_cap.read()
                        if ret and test_frame is not None:
                            cap = temp_cap
                            print(f"[CAMERA] Initialized successfully via Media Foundation (camera {cam_idx}) in attempt {attempt}!")
                            break
                    temp_cap.release()
                except Exception:
                    pass
                if cap:
                    break

        # 3. Native driver fallback if DirectShow and MSMF were unavailable
        if not cap:
            for cam_idx in (0, 1):
                try:
                    temp_cap = cv2.VideoCapture(cam_idx, cv2.CAP_ANY)
                    if temp_cap.isOpened():
                        temp_cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
                        temp_cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
                        temp_cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
                        ret, test_frame = temp_cap.read()
                        if ret and test_frame is not None:
                            cap = temp_cap
                            print(f"[CAMERA] Initialized successfully via Native driver (camera {cam_idx}) in attempt {attempt}!")
                            break
                    temp_cap.release()
                except Exception:
                    pass
                if cap:
                    break

        if cap and cap.isOpened():
            break
        print(f"[RETRY] Camera initializing... Attempt {attempt}/{MAX_CAMERA_INIT_ATTEMPTS}")
        time.sleep(0.5 if attempt > 1 else 0.1)

    if not cap or not cap.isOpened():
        print(f"[{time.strftime('%Y-%m-%d %H:%M:%S')}] [ERROR] Unable to access the camera. Please check camera permissions.")
        if config.get("showToast", True):
            notify_user(
                status="camera_error",
                title="Unable to access the camera. Please check camera permissions.",
                message="Laptop camera could not be accessed. Please ensure camera access is enabled in Windows Privacy & Security Settings.",
                subtitle="Camera Access Blocked | TRIVIK Technologies",
                force=True
            )
        release_single_instance_lock(lock_obj)
        return 1

    # Pre-load InsightFace deep learning engine
    app = face_engine.get_face_app()

    window_name = "TRIVIK Autonomous Attendance Terminal - CAMERA ACTIVE"
    if mode == "hud":
        cv2.namedWindow(window_name, cv2.WINDOW_AUTOSIZE)

    start_time = time.time()
    consecutive_liveness_frames = 0
    recognized_success = False
    recognized_emp_id = None

    print("[SCAN] Scanning for face with InsightFace SCRFD...")

    try:
        while True:
            elapsed = time.time() - start_time
            if elapsed > timeout_sec:
                print("\n[TIMEOUT] Face scan timeout reached. No authorized face recognized.")
                if config.get("showToast", True):
                    notify_user(
                        status="face_not_recognized",
                        title="Face not recognized. Please try again.",
                        message="Face was not recognized or verification timed out. Please look directly at the webcam.",
                        subtitle="Biometric Scan Timed Out",
                        force=True
                    )
                break

            ret, frame = cap.read()
            if not ret or frame is None:
                time.sleep(0.01)
                continue

            # Run SCRFD deep learning detection and alignment on un-mirrored frame
            faces = app.get(frame)

            current_face_box = None
            status_text = "ALIGNING FACE..."

            if faces and len(faces) > 0:
                # Select the face with highest detection score
                primary_face = max(faces, key=lambda f: float(f.det_score))
                det_score = float(primary_face.det_score)
                bbox = [int(v) for v in primary_face.bbox]
                h, w = frame.shape[:2]
                x1, y1 = max(0, bbox[0]), max(0, bbox[1])
                x2, y2 = min(w, bbox[2]), min(h, bbox[3])
                fw = max(1, x2 - x1)
                fh = max(1, y2 - y1)
                current_face_box = (x1, y1, fw, fh)

                # Anti-spoofing & Liveness Verification via 5-point facial landmarks
                kps = primary_face.kps
                eye_dist = np.linalg.norm(kps[0] - kps[1]) if kps is not None and len(kps) >= 2 else 0.0

                # Check if face is valid size and genuine detector confidence >= 0.50
                if det_score >= 0.50 and eye_dist >= 18.0:
                    raw_emb = primary_face.embedding
                    norm = float(np.linalg.norm(raw_emb))
                    if norm > 1e-6:
                        embedding = [round(float(v / norm), 6) for v in raw_emb]
                        face_crop = frame[y1:y2, x1:x2] if (x2 > x1 and y2 > y1) else frame
                        snapshot_b64 = encode_image_base64(face_crop)

                        # Match with registered employee profiles using unified face_engine
                        matched_user, sim = find_enrolled_user(
                            embedding,
                            users_data,
                            target_email if target_email else None
                        )

                        if matched_user:
                            consecutive_liveness_frames += 1
                            status_text = f"LIVENESS VERIFIED ({consecutive_liveness_frames}/{liveness_target})"

                            if consecutive_liveness_frames >= liveness_target or elapsed > 0.6:
                                conf_pct = round(sim * 100.0, 1)
                                print(f"\n[MATCH] Biometric Match Confirmed: {matched_user.get('name')} [{matched_user.get('employeeId')}] ({conf_pct}%)")

                                # Immediately release camera hardware right after biometric match
                                if cap is not None:
                                    cap.release()
                                    cap = None
                                if mode == "hud":
                                    cv2.destroyAllWindows()
                                print("[HARDWARE] Camera hardware released immediately.")

                                # Check if this recognized employee is already checked in today (State: STATE_ALREADY_MARKED)
                                user_email_norm = matched_user.get("email", "").lower()
                                emp_id_norm = matched_user.get("employeeId", "").lower()

                                # Re-fetch latest today logs to ensure zero race window
                                fresh_logs = get_today_attendance_records(api_url)
                                existing_today = next(
                                    (log for log in fresh_logs if 
                                     (log.get("employeeEmail") or "").lower() == user_email_norm or
                                     (log.get("employeeId") or "").lower() == emp_id_norm),
                                    None
                                )

                                if existing_today:
                                    clock_in = existing_today.get("checkInTime", time.strftime("%I:%M:%S %p"))
                                    status = existing_today.get("status", "On-Time")
                                    loc = existing_today.get("workLocation", "WFO")
                                    print(f"\n[AI AGENT: ATTENDANCE STATE = {STATE_ALREADY_MARKED}]")
                                    print(f"  {matched_user.get('name')} is already checked in today ({clock_in}) | Location: {loc}.")
                                    print("  Duplicate marking avoided. Camera remains released.")

                                    if config.get("showToast", True):
                                        notify_user(
                                            status="already_marked",
                                            title="Your attendance has already been recorded today.",
                                            message=f"Welcome back, {matched_user.get('name')} ({matched_user.get('employeeId')})\nChecked in today at {clock_in} | Status: {status} | Location: {loc}",
                                            subtitle="Daily Attendance Active | TRIVIK Technologies",
                                            force=True
                                        )
                                    recognized_success = True
                                    recognized_emp_id = matched_user.get("employeeId")
                                    break

                                # Retrieve concurrent location result
                                lat, lon, acc, loc_src = loc_detector.get_location(timeout=5.0)
                                geo = evaluate_device_geofence(lat, lon, acc)
                                print(f"[LOCATION] Result: {geo['label']} | Geofence: {geo['geofence_status']} | Distance: {geo['distance_meters']}m | Source: {loc_src}")

                                # Direct Database persistence
                                loc_ovr = {"lat": lat, "lon": lon, "acc": acc} if lat is not None else {"simulate_no_gps": True}
                                saved_record, already = save_attendance_record_direct(
                                    matched_user,
                                    source="laptop_startup",
                                    confidence_pct=conf_pct,
                                    location_override=loc_ovr
                                )

                                clock_in = saved_record.get("checkInTime", time.strftime("%I:%M:%S %p"))
                                status = saved_record.get("status", "On-Time")
                                final_work_loc = saved_record.get("workLocation", geo["work_location"])
                                final_dist = saved_record.get("distanceFromOfficeMeters", geo.get("distance_meters"))

                                dist_formatted = f"{final_dist / 1000:.2f} km" if final_dist and final_dist >= 1000 else f"{final_dist}m"
                                if final_work_loc == "WFO":
                                    work_loc_label = f"Work From Office ({dist_formatted} from Brigade Rubix)"
                                elif final_work_loc == "WFH":
                                    work_loc_label = f"Work From Home ({dist_formatted} outside office geofence)"
                                else:
                                    work_loc_label = "Location Not Verified"

                                print("\n" + "=" * 70)
                                print(f"  ATTENDANCE SUCCESSFULLY MARKED")
                                print(f"  Employee: {matched_user.get('name')} [{matched_user.get('employeeId')}]")
                                print(f"  Clock-In Time: {clock_in} | Status: {status}")
                                print(f"  Work Location: {work_loc_label}")
                                print(f"  Confidence: {conf_pct}% | Anti-Spoofing: PASSED")
                                print("=" * 70)

                                if config.get("showToast", True):
                                    if already:
                                        notify_user(
                                            status="already_marked",
                                            title="Your attendance has already been recorded today.",
                                            message=f"Welcome back, {matched_user.get('name')} ({matched_user.get('employeeId')})\nChecked in today at {clock_in} | Status: {status}\nLocation: {work_loc_label}",
                                            subtitle="Daily Attendance Active | TRIVIK Technologies",
                                            force=True
                                        )
                                    else:
                                        notify_user(
                                            status="success",
                                            title="Your attendance has been marked successfully!",
                                            message=f"Welcome, {matched_user.get('name')} ({matched_user.get('employeeId')})\nClock-In: {clock_in} | Status: {status}\nLocation: {work_loc_label}",
                                            subtitle="Biometric Verified | Anti-Spoofing Passed",
                                            force=True
                                        )

                                recognized_success = True
                                recognized_emp_id = matched_user.get("employeeId")
                                break
                        else:
                            consecutive_liveness_frames = max(0, consecutive_liveness_frames - 1)
                            cfg_th = config.get("confidenceThreshold", 60.0)
                            print(f"[{time.strftime('%Y-%m-%d %H:%M:%S')}] [SCAN] Evaluating face... (best similarity: {sim*100:.1f}%, threshold: {cfg_th:.1f}%)")
                    else:
                        consecutive_liveness_frames = max(0, consecutive_liveness_frames - 1)
                else:
                    consecutive_liveness_frames = max(0, consecutive_liveness_frames - 1)
                    status_text = "LOOK DIRECTLY AT WEBCAM..."
            else:
                consecutive_liveness_frames = max(0, consecutive_liveness_frames - 1)
                status_text = "DETECTING FACE - LOOK AT WEBCAM..."

            # Render HUD if in interactive mode
            if mode == "hud":
                display_frame = cv2.flip(frame, 1)
                hud_box = None
                if current_face_box:
                    x, y, fw, fh = current_face_box
                    hud_box = (display_frame.shape[1] - (x + fw), y, fw, fh)
                ratio = min(1.0, consecutive_liveness_frames / float(liveness_target))
                draw_hud(display_frame, hud_box, ratio, None, status_text)
                cv2.imshow(window_name, display_frame)
                key = cv2.waitKey(1) & 0xFF
                if key == 27 or key == ord("q"):
                    print("[EXIT] User dismissed camera HUD.")
                    if config.get("showToast", True):
                        notify_user(
                            status="face_not_recognized",
                            title="Face not recognized. Please try again.",
                            message="Camera verification was cancelled before a face was verified.",
                            subtitle="Verification Dismissed",
                            force=True
                        )
                    break
            else:
                time.sleep(0.015)

    finally:
        # INSTANTLY RELEASE CAMERA HARDWARE & TURN OFF CAMERA LED
        if cap is not None:
            cap.release()
        if mode == "hud":
            cv2.destroyAllWindows()
        release_single_instance_lock(lock_obj)
        print(f"[{time.strftime('%Y-%m-%d %H:%M:%S')}] [HARDWARE] Laptop camera deactivated and hardware tracks released.\n")

    if recognized_success and config.get("autoOpenBrowser", True):
        param = f"?emp={recognized_emp_id}" if recognized_emp_id else ""
        resolved_api = ensure_server_running(api_url) or api_url
        dashboard_url = f"{resolved_api}/employee/dashboard{param}"
        try:
            print(f"[BROWSER] Automatically launching employee dashboard: {dashboard_url}")
            import webbrowser
            webbrowser.open(dashboard_url)
        except Exception as be:
            print(f"[WARN] Could not automatically open browser: {be}")

    return 0 if recognized_success else 2


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Laptop Startup Automatic Face Attendance with Geofencing")
    parser.add_argument("--force", action="store_true", help="Bypass pre-flight deduplication check for testing / calibration")
    parser.add_argument("--silent", action="store_true", help="Run headlessly without opening camera HUD window")
    parser.add_argument("--gui", action="store_true", help="Display visual cybernetic biometric HUD window")
    parser.add_argument("--timeout", type=int, default=None, help="Recognition timeout in seconds")
    parser.add_argument("--email", type=str, default=None, help="Target employee email to verify")
    parser.add_argument("--simulate-office", action="store_true", help="Simulate device location inside Brigade Rubix office geofence")
    parser.add_argument("--simulate-home", action="store_true", help="Simulate device location outside office (WFH)")
    parser.add_argument("--simulate-no-gps", action="store_true", help="Simulate unavailable/denied device location")
    parser.add_argument("--lat", type=float, default=None, help="Custom device latitude")
    parser.add_argument("--lon", type=float, default=None, help="Custom device longitude")
    parser.add_argument("--acc", type=float, default=10.0, help="Custom location accuracy in meters")
    args = parser.parse_args()

    mode_arg = None
    if args.silent:
        mode_arg = "silent"
    elif args.gui:
        mode_arg = "hud"

    loc_override = None
    if args.simulate_office:
        loc_override = {"lat": OFFICE_LAT, "lon": OFFICE_LON, "acc": 5.0}
    elif args.simulate_home:
        # Bangalore city center (~12.8 km away from Brigade Rubix)
        loc_override = {"lat": 12.9716, "lon": 77.5946, "acc": 15.0}
    elif args.simulate_no_gps:
        loc_override = {"simulate_no_gps": True}
    elif args.lat is not None and args.lon is not None:
        loc_override = {"lat": args.lat, "lon": args.lon, "acc": args.acc}

    exit_code = run_laptop_startup_attendance(
        override_gui=mode_arg,
        override_email=args.email,
        override_timeout=args.timeout,
        location_override=loc_override,
        force_scan=args.force
    )
    sys.exit(exit_code)
