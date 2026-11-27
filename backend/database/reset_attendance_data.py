"""
TRIVIK TECHNOLOGIES - ATTENDFLOW AI
Database Reset Tool: Clears all attendance records, logs, and sessions while preserving users, biometrics, and configuration.
"""

import os
import sys
import json
import shutil
import sqlite3
from datetime import datetime

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
WORKSPACE_ROOT = os.path.abspath(os.path.join(BACKEND_DIR, ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from database.connection import get_db_connection, get_env_config

TIMESTAMP = datetime.now().strftime("%Y%m%d_%H%M%S")
BACKUP_DIR = os.path.join(WORKSPACE_ROOT, "private_backups", f"backup_before_reset_{TIMESTAMP}")


def create_backup():
    print(f"\n[BACKUP] Creating full pre-reset backup at: {BACKUP_DIR}")
    os.makedirs(BACKUP_DIR, exist_ok=True)

    files_to_backup = [
        os.path.join(BACKEND_DIR, "database", "attendflow.db"),
        os.path.join(BACKEND_DIR, "database", "attendflow_backup.db"),
        os.path.join(BACKEND_DIR, "database", "active_session.json"),
        os.path.join(WORKSPACE_ROOT, "frontend", "data", "attendflow.db"),
        os.path.join(WORKSPACE_ROOT, "frontend", "data", "attendance.json"),
        os.path.join(WORKSPACE_ROOT, "frontend", "data", "users.json"),
        os.path.join(WORKSPACE_ROOT, "frontend", "data", "active_session.json"),
    ]

    for f in files_to_backup:
        if os.path.exists(f):
            dest_name = f.replace(WORKSPACE_ROOT, "").strip("\\/").replace("\\", "_").replace("/", "_")
            dest = os.path.join(BACKUP_DIR, dest_name)
            shutil.copy2(f, dest)
            print(f"  -> Backed up: {os.path.basename(f)} -> {dest_name}")


def reset_sqlite(db_path):
    if not os.path.exists(db_path):
        return
    print(f"\n[SQLITE RESET] Cleaning {db_path}...")
    conn = sqlite3.connect(db_path)
    cur = conn.cursor()
    cur.execute("PRAGMA foreign_keys = OFF;")

    tables_to_clear = [
        "attendance_records",
        "wfo_attendance_records",
        "wfh_attendance_records",
        "audit_logs",
        "leave_requests",
    ]

    for t in tables_to_clear:
        try:
            cur.execute(f"DELETE FROM {t};")
            print(f"  -> Cleared table: {t}")
        except Exception as e:
            print(f"  -> Table {t} note: {e}")

    # Reset sqlite_sequence for auto-increment if exists
    try:
        cur.execute("DELETE FROM sqlite_sequence WHERE name IN ('attendance_records', 'audit_logs', 'leave_requests');")
    except Exception:
        pass

    cur.execute("PRAGMA foreign_keys = ON;")
    conn.commit()
    conn.close()


def reset_mysql(cfg):
    try:
        import pymysql
        print(f"\n[MYSQL RESET] Connecting to MySQL server at {cfg['host']}:{cfg['port']}...")
        conn = pymysql.connect(
            host=cfg["host"],
            port=cfg["port"],
            user=cfg["user"],
            password=cfg["password"],
            database=cfg["database"],
            charset="utf8mb4",
            autocommit=True
        )
        with conn.cursor() as cur:
            cur.execute("SET FOREIGN_KEY_CHECKS = 0;")
            tables_to_clear = [
                "attendance_records",
                "wfo_attendance_records",
                "wfh_attendance_records",
                "audit_logs",
                "leave_requests"
            ]
            for t in tables_to_clear:
                try:
                    cur.execute(f"TRUNCATE TABLE `{t}`;")
                    print(f"  -> Truncated MySQL table: {t}")
                except Exception as e:
                    # Fallback to DELETE
                    cur.execute(f"DELETE FROM `{t}`;")
                    print(f"  -> Deleted rows from MySQL table: {t}")
            cur.execute("SET FOREIGN_KEY_CHECKS = 1;")
        conn.close()
        print("  -> MySQL database reset complete.")
    except Exception as e:
        print(f"  -> MySQL Reset Note: {e}")


def reset_files():
    print("\n[FILES RESET] Resetting active sessions and JSON caches...")

    # Reset attendance.json
    att_json = os.path.join(WORKSPACE_ROOT, "frontend", "data", "attendance.json")
    if os.path.exists(os.path.dirname(att_json)):
        with open(att_json, "w", encoding="utf-8") as f:
            json.dump([], f, indent=2)
        print("  -> Cleared frontend/data/attendance.json to empty list []")

    # Remove active_session.json in backend & frontend
    for sess_path in [
        os.path.join(BACKEND_DIR, "database", "active_session.json"),
        os.path.join(WORKSPACE_ROOT, "frontend", "data", "active_session.json"),
    ]:
        if os.path.exists(sess_path):
            try:
                os.remove(sess_path)
                print(f"  -> Removed active session file: {os.path.relpath(sess_path, WORKSPACE_ROOT)}")
            except Exception as e:
                print(f"  -> Could not remove {sess_path}: {e}")

    # Remove toast stamps and daily completion markers
    db_dir = os.path.join(BACKEND_DIR, "database")
    for f in os.listdir(db_dir):
        if f.startswith(".toast_stamp_") or f.startswith(".attendance_completed_"):
            try:
                os.remove(os.path.join(db_dir, f))
                print(f"  -> Removed marker/stamp: {f}")
            except Exception:
                pass


def verify():
    print("\n[VERIFICATION] Verifying post-reset state:")
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        for t in ["users", "face_biometrics", "office_locations", "attendance_records", "wfo_attendance_records", "wfh_attendance_records", "audit_logs"]:
            if getattr(conn, "is_mysql", False):
                cur.execute(f"SELECT COUNT(*) FROM `{t}`")
            else:
                cur.execute(f"SELECT COUNT(*) FROM {t}")
            cnt = cur.fetchone()[0]
            print(f"  - Table {t:<26}: {cnt} rows")
    finally:
        conn.close()


def main():
    print("=" * 70)
    print("  TRIVIK TECHNOLOGIES - ATTENDFLOW AI DATA RESET ENGINE")
    print("=" * 70)
    create_backup()

    # 1. Reset SQLite databases
    backend_db = os.path.join(BACKEND_DIR, "database", "attendflow.db")
    frontend_db = os.path.join(WORKSPACE_ROOT, "frontend", "data", "attendflow.db")
    reset_sqlite(backend_db)
    reset_sqlite(frontend_db)

    # 2. Reset MySQL
    cfg = get_env_config()
    reset_mysql(cfg)

    # 3. Reset JSON files & active sessions
    reset_files()

    # 4. Verify
    verify()
    print("\n" + "=" * 70)
    print("  DATABASE RESET SUCCESSFULLY COMPLETED")
    print("  All past attendance records cleared. User profiles & faces preserved.")
    print("=" * 70)


if __name__ == "__main__":
    main()
