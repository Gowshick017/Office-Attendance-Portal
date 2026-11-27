"""
TRIVIK TECHNOLOGIES - ATTENDFLOW AI
Database Inspector Tool (MySQL attendance_flow & SQLite)
Displays database tables, schemas, relationships, and record counts.
"""

import os
import sys

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from database.connection import (
    get_db_connection,
    get_active_database_info,
    get_env_config,
    test_mysql_ping
)


def inspect():
    cfg = get_env_config()
    info = get_active_database_info()

    print("=" * 80)
    print("  ATTENDFLOW AI - DATABASE INSPECTION REPORT")
    print(f"  Configured Target: MySQL (Schema: `{cfg['database']}` for MySQL Workbench)")
    print(f"  Active Connection: {info['active_type'].upper()}")
    print(f"  MySQL Server:      {cfg['host']}:{cfg['port']} (User: {cfg['user']})")
    print(f"  MySQL Status:      {info['mysql_status']}")
    print(f"  Details:           {info['mysql_message']}")
    print("=" * 80)

    conn = get_db_connection()
    try:
        cur = conn.cursor()

        if conn.is_mysql:
            # Query MySQL tables
            cur.execute("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE';")
            tables = [r[0] for r in cur.fetchall()]
            print("\n[MYSQL 'attendance_flow' TABLES & ROW COUNTS]")
            print(f"{'Table Name':<28} | {'Rows':<8}")
            print("-" * 42)
            for t in tables:
                cnt_cur = conn.execute(f"SELECT COUNT(*) as c FROM `{t}`")
                row = cnt_cur.fetchone()
                print(f"{t:<28} | {row['c']:<8}")

            # Directory
            print("\n" + "=" * 80)
            print("  EMPLOYEE DIRECTORY (FROM MySQL attendance_flow)")
            print("=" * 80)
            cur.execute("""
                SELECT u.employee_id, u.name, u.email, u.department_name, u.position_title, u.role,
                       (SELECT COUNT(*) FROM face_biometrics fb WHERE fb.user_id = u.id) as has_face
                FROM users u ORDER BY u.employee_id
            """)
            for emp in cur.fetchall():
                bio_status = "[ENROLLED]" if emp["has_face"] else "[NOT ENROLLED]"
                print(f"  [{emp['employee_id']}] {emp['name']:<20} | {emp['department_name']:<22} | {emp['role']:<8} | {bio_status}")

        else:
            # SQLite fallback inspection
            cur.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
            tables = [r[0] for r in cur.fetchall()]

            print("\n[LOCAL STORAGE TABLES & RECORD COUNTS]")
            print(f"{'Table Name':<28} | {'Rows':<8}")
            print("-" * 42)
            for t in tables:
                cnt_cur = conn.execute(f"SELECT COUNT(*) as c FROM `{t}`")
                row = cnt_cur.fetchone()
                print(f"{t:<28} | {row['c']:<8}")

            print("\n" + "=" * 80)
            print("  EMPLOYEE DIRECTORY & BIOMETRICS STATUS")
            print("=" * 80)
            cur.execute("""
                SELECT u.employee_id, u.name, u.email, u.department_name, u.position_title, u.role,
                       (SELECT COUNT(*) FROM face_biometrics fb WHERE fb.user_id = u.id) as has_face
                FROM users u ORDER BY u.employee_id
            """)
            for emp in cur.fetchall():
                bio_status = "[ENROLLED]" if emp["has_face"] else "[NOT ENROLLED]"
                print(f"  [{emp['employee_id']}] {emp['name']:<20} | {emp['department_name']:<22} | {emp['role']:<8} | {bio_status}")

            print("\n" + "=" * 80)
            print("  NOTE: MySQL database is ready for your password in backend/.env")
            print("  Run 'python backend/database/init_db.py' or open attendance_flow_workbench.sql")
            print("=" * 80)

    finally:
        conn.close()


if __name__ == "__main__":
    inspect()
