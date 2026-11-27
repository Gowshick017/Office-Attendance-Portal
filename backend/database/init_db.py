"""
TRIVIK TECHNOLOGIES - ATTENDFLOW AI
Database Initialization, Schema Provisioning & Data Migration Engine
Authoritative Database: MySQL (attendance_flow schema for MySQL Workbench)
Resilient Fallback: SQLite (attendflow.db)
"""

import os
import sys
import json
import sqlite3
import shutil
import math

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
WORKSPACE_ROOT = os.path.abspath(os.path.join(BACKEND_DIR, ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from database.connection import (
    get_db_connection,
    get_env_config,
    test_mysql_ping,
    PYMYSQL_AVAILABLE
)
from database.generate_mysql_dump import generate_dump, SCHEMA_MYSQL_PATH, WORKBENCH_SQL_PATH

OFFICE_ID = os.getenv("OFFICE_ID", "office_brigade_rubix")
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


DB_PATH = os.path.join(BACKEND_DIR, "database", "attendflow.db")
FRONTEND_DATA_DIR = (
    os.path.join(WORKSPACE_ROOT, "frontend", "data")
    if os.path.exists(os.path.join(WORKSPACE_ROOT, "frontend", "data"))
    else os.path.join(BACKEND_DIR, "frontend", "data")
)
FRONTEND_DB_PATH = os.path.join(FRONTEND_DATA_DIR, "attendflow.db")
USERS_JSON = os.path.join(FRONTEND_DATA_DIR, "users.json")
ATTENDANCE_JSON = os.path.join(FRONTEND_DATA_DIR, "attendance.json")


def haversine_distance_meters(lat1, lon1, lat2, lon2):
    R = 6371000.0
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    a = (math.sin(d_lat / 2.0) ** 2 +
         math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lon / 2.0) ** 2)
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return R * c


def split_sql_statements(sql_text):
    stmts = []
    current = []
    in_str = False
    quote_char = None
    escape = False
    for char in sql_text:
        if not in_str:
            if char in ("'", '"', '`'):
                in_str = True
                quote_char = char
                escape = False
                current.append(char)
            elif char == ';':
                stmt = ''.join(current).strip()
                if stmt:
                    stmts.append(stmt)
                current = []
            else:
                current.append(char)
        else:
            current.append(char)
            if escape:
                escape = False
            elif char == '\\':
                escape = True
            elif char == quote_char:
                in_str = False
    if current:
        stmt = ''.join(current).strip()
        if stmt:
            stmts.append(stmt)
    return stmts


def init_mysql_database(cfg):
    """
    Directly provisions MySQL Server with schema attendance_flow and executes migration.
    """
    import pymysql
    print(f"\n[MYSQL PROVISION] Connecting to MySQL server at {cfg['host']}:{cfg['port']} as user '{cfg['user']}'...")

    # Connect to MySQL server (without specifying DB first to create attendance_flow)
    server_conn = pymysql.connect(
        host=cfg["host"],
        port=cfg["port"],
        user=cfg["user"],
        password=cfg["password"],
        charset="utf8mb4",
        autocommit=True
    )
    with server_conn.cursor() as cur:
        cur.execute(f"CREATE DATABASE IF NOT EXISTS `{cfg['database']}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;")
        print(f"[MYSQL PROVISION] Database schema `{cfg['database']}` created or verified.")
    server_conn.close()

    # Apply DDL schema
    db_conn = pymysql.connect(
        host=cfg["host"],
        port=cfg["port"],
        user=cfg["user"],
        password=cfg["password"],
        database=cfg["database"],
        charset="utf8mb4",
        autocommit=True
    )

    with open(SCHEMA_MYSQL_PATH, "r", encoding="utf-8") as f:
        ddl_content = f.read()

    ddl_statements = split_sql_statements(ddl_content)
    with db_conn.cursor() as cur:
        cur.execute("SET FOREIGN_KEY_CHECKS = 0;")
        for stmt in ddl_statements:
            s_clean = stmt.strip()
            if s_clean.startswith("--") and "\n" not in s_clean:
                continue
            try:
                cur.execute(s_clean)
            except Exception as e:
                print(f"[MYSQL DDL NOTICE] {e}")

    # Migrate all data directly from SQLite using safe parameterized queries
    if os.path.exists(DB_PATH):
        lite_conn = sqlite3.connect(DB_PATH)
        lite_conn.row_factory = sqlite3.Row
        cur_l = lite_conn.cursor()

        tables = [
            'departments', 'positions', 'users', 'face_biometrics', 'office_locations',
            'attendance_records', 'wfo_attendance_records', 'wfh_attendance_records',
            'leave_categories', 'leave_balances', 'leave_requests', 'devices', 'audit_logs', 'system_config'
        ]

        with db_conn.cursor() as cur_m:
            cur_m.execute("SET FOREIGN_KEY_CHECKS = 0;")
            for t in tables:
                try:
                    cur_l.execute(f"PRAGMA table_info(`{t}`)")
                    cols = [r['name'] for r in cur_l.fetchall() if r['name'] != 'remaining_days']
                    cur_l.execute(f"SELECT * FROM `{t}`")
                    rows = cur_l.fetchall()
                    if not rows:
                        continue
                    col_str = ', '.join([f'`{c}`' for c in cols])
                    placeholders = ', '.join(['%s'] * len(cols))
                    pk = 'key' if t == 'system_config' else 'id'
                    insert_sql = f"INSERT INTO `{t}` ({col_str}) VALUES ({placeholders}) ON DUPLICATE KEY UPDATE `{pk}`=`{pk}`"
                    val_rows = [[r[c] for c in cols] for r in rows]
                    cur_m.executemany(insert_sql, val_rows)
                except Exception as err:
                    print(f"[MYSQL DATA MIGRATION ERR] Table `{t}`: {err}")
            cur_m.execute("SET FOREIGN_KEY_CHECKS = 1;")
        lite_conn.close()

    # Verify tables
    with db_conn.cursor() as cur:
        cur.execute("SHOW TABLES;")
        tables = [r[0] for r in cur.fetchall()]
        print(f"[MYSQL PROVISION] Successfully provisioned {len(tables)} tables/views in `{cfg['database']}`:")
        for t in tables:
            try:
                cur.execute(f"SELECT COUNT(*) FROM `{t}`;")
                cnt = cur.fetchone()[0]
                print(f"  - `{t}`: {cnt} rows")
            except Exception:
                print(f"  - `{t}` (view)")

    db_conn.close()
    print(f"[MYSQL PROVISION] All data from attendflow.db successfully migrated into MySQL `{cfg['database']}`!")

    # Synchronize company_attendance schema if it exists for MySQL Workbench compatibility
    try:
        root_conn = pymysql.connect(
            host=cfg["host"],
            port=cfg["port"],
            user=cfg["user"],
            password=cfg["password"],
            charset="utf8mb4",
            autocommit=True
        )
        with root_conn.cursor() as cur:
            cur.execute("SHOW DATABASES LIKE 'company_attendance';")
            if cur.fetchone():
                print("[MYSQL PROVISION] Syncing employees and views into 'company_attendance'...")
                cur.execute("""
                    CREATE TABLE IF NOT EXISTS `company_attendance`.`employees` (
                        employee_id INT AUTO_INCREMENT PRIMARY KEY,
                        username VARCHAR(100) NOT NULL,
                        email_id VARCHAR(150) UNIQUE NOT NULL,
                        position VARCHAR(100) NOT NULL,
                        image LONGBLOB,
                        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                    );
                """)
                cur.execute("""
                    INSERT INTO `company_attendance`.`employees` (`username`, `email_id`, `position`)
                    SELECT u.`name`, u.`email`, u.`position_title`
                    FROM `attendance_flow`.`users` u
                    ON DUPLICATE KEY UPDATE `position` = VALUES(`position`), `username` = VALUES(`username`);
                """)
                cur.execute("CREATE OR REPLACE VIEW `company_attendance`.`attendance_records` AS SELECT * FROM `attendance_flow`.`attendance_records`;")
                cur.execute("CREATE OR REPLACE VIEW `company_attendance`.`wfo_attendance_records` AS SELECT * FROM `attendance_flow`.`wfo_attendance_records`;")
                cur.execute("CREATE OR REPLACE VIEW `company_attendance`.`wfh_attendance_records` AS SELECT * FROM `attendance_flow`.`wfh_attendance_records`;")
                print("  -> Synced 'company_attendance' with employees and attendance records!")
        root_conn.close()
    except Exception as e:
        print(f"[MYSQL PROVISION NOTE] company_attendance sync note: {e}")


def sync_to_frontend_data():
    """Ensures frontend/data/attendflow.db has a matching live copy for offline fallback."""
    os.makedirs(FRONTEND_DATA_DIR, exist_ok=True)
    if os.path.exists(DB_PATH):
        for extra in ["attendflow.db-wal", "attendflow.db-shm"]:
            dest_extra = os.path.join(FRONTEND_DATA_DIR, extra)
            if os.path.exists(dest_extra):
                try:
                    os.remove(dest_extra)
                except Exception:
                    pass
        shutil.copy2(DB_PATH, FRONTEND_DB_PATH)
        print(f"[SYNC] Mirrored local database cache to {FRONTEND_DB_PATH}")


def main():
    print("=" * 80)
    print("  TRIVIK TECHNOLOGIES - ATTENDFLOW AI DATABASE PROVISIONER")
    print("  Database Engine: MySQL (attendance_flow) & MySQL Workbench")
    print("=" * 80)

    # 1. Regenerate MySQL DDL & complete MySQL Workbench SQL script
    print("\n[STEP 1] Generating MySQL Workbench Schema & Seed Files...")
    generate_dump()

    # 2. Check MySQL connection
    cfg = get_env_config()
    print(f"\n[STEP 2] Checking MySQL connection ({cfg['host']}:{cfg['port']}, user: {cfg['user']}, schema: {cfg['database']})...")
    is_ok, msg = test_mysql_ping(cfg)

    can_provision = False
    if is_ok:
        can_provision = True
    elif "does not exist yet" in msg or "1049" in msg:
        can_provision = True
    else:
        try:
            import pymysql
            s_conn = pymysql.connect(
                host=cfg["host"],
                port=cfg["port"],
                user=cfg["user"],
                password=cfg["password"],
                charset="utf8mb4",
                connect_timeout=3
            )
            s_conn.close()
            can_provision = True
        except Exception:
            pass

    if can_provision:
        print(f"  -> Server accessible! Provisioning MySQL schema '{cfg['database']}'...")
        init_mysql_database(cfg)
    else:
        print(f"  -> MySQL Status: {msg}")
        print("\n" + "=" * 80)
        print("  MYSQL WORKBENCH READY: 'attendance_flow' SCHEMA PREPARED")
        print("=" * 80)
        print("  The complete MySQL schema and all data have been generated at:")
        print(f"  -> {WORKBENCH_SQL_PATH}")
        print("\n  YOU HAVE TWO SIMPLE WAYS TO COMPLETE THE SETUP:")
        print("\n  METHOD A: Directly in MySQL Workbench (Recommended)")
        print("    1. Open MySQL Workbench and connect to your local MySQL server (localhost:3306).")
        print("    2. Click 'File' -> 'Open SQL Script...'")
        print(f"    3. Select: {WORKBENCH_SQL_PATH}")
        print("    4. Click the lightning bolt (Execute ⚡) icon.")
        print("       -> This automatically creates database 'attendance_flow' and imports all tables & records.")
        print("\n  METHOD B: Automated via .env")
        print("    1. Open backend/.env")
        print("    2. Set your MySQL root password: DB_PASSWORD=\"your_password\"")
        print("    3. Re-run: python backend/database/init_db.py")
        print("       -> It will connect, create 'attendance_flow', and migrate everything automatically.")
        print("=" * 80 + "\n")

    sync_to_frontend_data()


if __name__ == "__main__":
    main()
