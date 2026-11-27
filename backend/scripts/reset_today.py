import os
import sys
import sqlite3
import json
import time
from datetime import datetime

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
WORKSPACE_ROOT = os.path.abspath(os.path.join(BACKEND_DIR, ".."))
DATABASE_DIR = os.path.join(BACKEND_DIR, "database")

if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

today = datetime.now().strftime("%Y-%m-%d")

# 1. Clear today from authoritative relational database (MySQL & SQLite)
try:
    from database.connection import get_db_connection
    with get_db_connection() as conn:
        q = "DELETE FROM attendance_records WHERE date = %s;" if getattr(conn, "is_mysql", False) else "DELETE FROM attendance_records WHERE date = ?;"
        conn.execute(q, (today,))
        q_wfo = "DELETE FROM wfo_attendance_records WHERE date = %s;" if getattr(conn, "is_mysql", False) else "DELETE FROM wfo_attendance_records WHERE date = ?;"
        conn.execute(q_wfo, (today,))
        q_wfh = "DELETE FROM wfh_attendance_records WHERE date = %s;" if getattr(conn, "is_mysql", False) else "DELETE FROM wfh_attendance_records WHERE date = ?;"
        conn.execute(q_wfh, (today,))
        conn.commit()
    print(f"[OK] Cleared today ({today}) records via authoritative database connection.")
except Exception as e:
    print(f"[WARN] Error clearing authoritative database: {e}")

# Also ensure SQLite local file is cleared
db_path = os.path.join(DATABASE_DIR, "attendflow.db")
if os.path.exists(db_path):
    try:
        s_conn = sqlite3.connect(db_path)
        cur = s_conn.cursor()
        cur.execute("DELETE FROM attendance_records WHERE date = ?", (today,))
        cur.execute("DELETE FROM wfo_attendance_records WHERE date = ?", (today,))
        cur.execute("DELETE FROM wfh_attendance_records WHERE date = ?", (today,))
        s_conn.commit()
        print(f"[OK] Cleared today ({today}) records from local attendflow.db.")
        s_conn.close()
    except Exception as e:
        print(f"[WARN] SQLite clear note: {e}")

# 2. Clear attendance.json for today
att_json = os.path.join(WORKSPACE_ROOT, "frontend", "data", "attendance.json")
if os.path.exists(att_json):
    try:
        with open(att_json, "r", encoding="utf-8") as f:
            records = json.load(f)
        filtered = [r for r in records if r.get("date") != today]
        with open(att_json, "w", encoding="utf-8") as f:
            json.dump(filtered, f, indent=2)
        print(f"[OK] Filtered today ({today}) from frontend/data/attendance.json.")
    except Exception as e:
        print(f"[WARN] Error updating attendance.json: {e}")

# 3. Remove daily marker, active session, and toast stamps
for f in os.listdir(DATABASE_DIR):
    if f.startswith(".attendance_completed_") or f.startswith(".toast_stamp_") or f == "active_session.json":
        try:
            os.remove(os.path.join(DATABASE_DIR, f))
            print(f"[OK] Removed marker/stamp/session: {f}")
        except Exception:
            pass

fe_session = os.path.join(WORKSPACE_ROOT, "frontend", "data", "active_session.json")
if os.path.exists(fe_session):
    try:
        os.remove(fe_session)
        print("[OK] Removed frontend active_session.json")
    except Exception:
        pass

print("\n[SUCCESS] Today's attendance reset! You can now test laptop startup attendance fresh.")
