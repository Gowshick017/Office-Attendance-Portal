"""
TRIVIK TECHNOLOGIES - ATTENDFLOW AI
Unified Database Adapter (MySQL & SQLite)
Primary Database: MySQL (attendance_flow schema for MySQL Workbench)
Resilient Fallback: SQLite (backend/database/attendflow.db)
"""

import os
import sys
import re
import json
import sqlite3
from typing import Optional, Any, Dict, List, Tuple

# Load environment configuration
BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
ENV_PATH = os.path.join(BACKEND_DIR, ".env")

try:
    from dotenv import load_dotenv
    if os.path.exists(ENV_PATH):
        load_dotenv(ENV_PATH, override=True)
except Exception:
    pass

try:
    import pymysql
    import pymysql.cursors
    PYMYSQL_AVAILABLE = True
except ImportError:
    PYMYSQL_AVAILABLE = False


def get_env_config() -> Dict[str, Any]:
    return {
        "db_type": os.getenv("DB_TYPE", "mysql").strip().lower(),
        "host": os.getenv("DB_HOST", "localhost").strip(),
        "port": int(os.getenv("DB_PORT", "3306")),
        "user": os.getenv("DB_USER", "root").strip(),
        "password": os.getenv("DB_PASSWORD", ""),
        "database": os.getenv("DB_NAME", "attendance_flow").strip(),
        "sqlite_path": os.getenv("DB_PATH", os.path.join(BACKEND_DIR, "database", "attendflow.db"))
    }


class DictRow(dict):
    """
    Dictionary row subclass that supports both key-based access (`row['email']`)
    and integer-index-based access (`row[0]`), ensuring 100% compatibility with sqlite3.Row.
    """
    def __getitem__(self, item):
        if isinstance(item, int):
            values = list(self.values())
            if 0 <= item < len(values):
                return values[item]
            raise IndexError(f"Tuple index {item} out of range (length {len(values)})")
        return super().__getitem__(item)

    def get(self, k, default=None):
        if isinstance(k, int):
            values = list(self.values())
            return values[k] if 0 <= k < len(values) else default
        return super().get(k, default)


def adapt_sql_for_mysql(sql: str) -> str:
    """
    Translates standard SQLite statements and placeholders into MySQL 8.0 syntax.
    """
    s = sql.strip()

    # Pragma compatibility
    if re.match(r"^\s*PRAGMA\s+foreign_keys", s, re.IGNORECASE):
        return "SET FOREIGN_KEY_CHECKS = 1;"
    if re.match(r"^\s*PRAGMA\s+journal_mode", s, re.IGNORECASE):
        return "SELECT 1;"

    # Parameter placeholders: ? -> %s
    s = s.replace("?", "%s")

    # Time functions
    s = re.sub(r"datetime\(\s*'now'\s*,\s*'localtime'\s*\)", "NOW()", s, flags=re.IGNORECASE)
    s = re.sub(r"datetime\(\s*'now'\s*\)", "NOW()", s, flags=re.IGNORECASE)

    # Insert variants
    s = re.sub(r"\bINSERT\s+OR\s+REPLACE\s+INTO\b", "REPLACE INTO", s, flags=re.IGNORECASE)
    s = re.sub(r"\bINSERT\s+OR\s+IGNORE\s+INTO\b", "INSERT IGNORE INTO", s, flags=re.IGNORECASE)

    # Upsert ON CONFLICT(...) DO UPDATE SET excluded.x -> VALUES(x)
    s = re.sub(r"\bON\s+CONFLICT\s*\([^)]*\)\s*DO\s+UPDATE\s+SET\b", "ON DUPLICATE KEY UPDATE", s, flags=re.IGNORECASE)
    s = re.sub(r"\bexcluded\.(\w+)", r"VALUES(\1)", s, flags=re.IGNORECASE)

    return s


class MySQLCursorWrapper:
    def __init__(self, raw_cursor):
        self._cur = raw_cursor

    def execute(self, sql: str, params: Any = None):
        adapted = adapt_sql_for_mysql(sql)
        if params is None:
            self._cur.execute(adapted)
        else:
            if isinstance(params, (list, tuple)):
                self._cur.execute(adapted, params)
            elif isinstance(params, dict):
                self._cur.execute(adapted, params)
            else:
                self._cur.execute(adapted, (params,))
        return self

    def fetchone(self) -> Optional[DictRow]:
        row = self._cur.fetchone()
        return DictRow(row) if row is not None else None

    def fetchall(self) -> List[DictRow]:
        rows = self._cur.fetchall()
        return [DictRow(r) for r in rows]

    def fetchmany(self, size=None) -> List[DictRow]:
        rows = self._cur.fetchmany(size) if size else self._cur.fetchmany()
        return [DictRow(r) for r in rows]

    @property
    def lastrowid(self):
        return self._cur.lastrowid

    @property
    def rowcount(self):
        return self._cur.rowcount

    def close(self):
        self._cur.close()

    def __iter__(self):
        for r in self._cur:
            yield DictRow(r)


class MySQLConnectionWrapper:
    def __init__(self, raw_conn):
        self.raw_conn = raw_conn
        self.is_mysql = True

    def cursor(self):
        return MySQLCursorWrapper(self.raw_conn.cursor(pymysql.cursors.DictCursor))

    def execute(self, sql: str, params: Any = None):
        cur = self.cursor()
        cur.execute(sql, params)
        return cur

    def commit(self):
        self.raw_conn.commit()

    def rollback(self):
        self.raw_conn.rollback()

    def close(self):
        self.raw_conn.close()

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        if exc_type:
            self.rollback()
        else:
            self.commit()
        self.close()


class SQLiteConnectionWrapper:
    def __init__(self, raw_conn):
        self.raw_conn = raw_conn
        self.raw_conn.row_factory = sqlite3.Row
        self.is_mysql = False

    def cursor(self):
        return self.raw_conn.cursor()

    def execute(self, sql: str, params: Any = None):
        if params is None:
            return self.raw_conn.execute(sql)
        return self.raw_conn.execute(sql, params)

    def commit(self):
        self.raw_conn.commit()

    def rollback(self):
        self.raw_conn.rollback()

    def close(self):
        self.raw_conn.close()

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        if exc_type:
            self.rollback()
        else:
            self.commit()
        self.close()


def test_mysql_ping(config: Optional[Dict[str, Any]] = None) -> Tuple[bool, str]:
    """
    Tests direct connectivity to the MySQL database server and attendance_flow schema.
    """
    if not PYMYSQL_AVAILABLE:
        return False, "pymysql library is not installed in the Python environment."

    cfg = config or get_env_config()
    try:
        conn = pymysql.connect(
            host=cfg["host"],
            port=cfg["port"],
            user=cfg["user"],
            password=cfg["password"],
            database=cfg["database"],
            charset="utf8mb4",
            connect_timeout=3
        )
        conn.close()
        return True, f"Successfully connected to MySQL server at {cfg['host']}:{cfg['port']} (schema: {cfg['database']})."
    except pymysql.err.OperationalError as e:
        code, msg = e.args[0], e.args[1] if len(e.args) > 1 else str(e)
        if code == 1045:
            return False, f"Access denied for user '{cfg['user']}' (password required or invalid). Please enter password in .env."
        elif code == 1049:
            return False, f"Database schema '{cfg['database']}' does not exist yet. Run init_db.py or load attendance_flow_workbench.sql."
        elif code in (2003, 2002):
            return False, f"Cannot connect to MySQL server at {cfg['host']}:{cfg['port']}. Please verify MySQL service is running."
        return False, f"MySQL OperationalError ({code}): {msg}"
    except Exception as e:
        return False, f"MySQL connection error: {e}"


_notice_printed = False

def get_db_connection(force_sqlite: bool = False):
    """
    Authoritative database connection factory.
    1. If force_sqlite is True or DB_TYPE='sqlite', returns SQLite connection.
    2. If DB_TYPE='mysql', connects to MySQL schema attendance_flow.
    3. If MySQL credentials are not yet entered or server is unreachable, logs a single
       instructional notice and gracefully serves from the local SQLite store so the app never crashes.
    """
    global _notice_printed
    cfg = get_env_config()

    if not force_sqlite and cfg["db_type"] == "mysql" and PYMYSQL_AVAILABLE:
        try:
            raw_conn = pymysql.connect(
                host=cfg["host"],
                port=cfg["port"],
                user=cfg["user"],
                password=cfg["password"],
                database=cfg["database"],
                charset="utf8mb4",
                autocommit=False,
                connect_timeout=3
            )
            return MySQLConnectionWrapper(raw_conn)
        except pymysql.err.OperationalError as e:
            code = e.args[0] if len(e.args) > 0 else 0
            if not _notice_printed:
                if code == 1045:
                    print("\n[ATTENDFLOW DB NOTICE] MySQL 'attendance_flow' configured.")
                    print("  -> Authentication pending: Please set DB_PASSWORD in backend/.env")
                    print("  -> Temporarily using local SQLite fallback so services continue uninterrupted.\n")
                elif code == 1049:
                    print(f"\n[ATTENDFLOW DB NOTICE] Schema '{cfg['database']}' not found in MySQL yet.")
                    print("  -> Run 'python backend/database/init_db.py' or open 'backend/database/attendance_flow_workbench.sql' in MySQL Workbench.\n")
                _notice_printed = True
        except Exception as e:
            if not _notice_printed:
                print(f"[ATTENDFLOW DB WARN] MySQL connection failed ({e}). Falling back to SQLite.")
                _notice_printed = True

    # SQLite fallback
    sqlite_file = cfg["sqlite_path"]
    if not os.path.isabs(sqlite_file):
        sqlite_file = os.path.join(BACKEND_DIR, sqlite_file)
    os.makedirs(os.path.dirname(sqlite_file), exist_ok=True)

    raw_conn = sqlite3.connect(sqlite_file, timeout=10.0)
    raw_conn.execute("PRAGMA foreign_keys = ON;")
    raw_conn.execute("PRAGMA journal_mode = WAL;")
    return SQLiteConnectionWrapper(raw_conn)


def get_active_database_info() -> Dict[str, Any]:
    cfg = get_env_config()
    is_mysql_ok, ping_msg = test_mysql_ping(cfg)
    return {
        "configured_type": cfg["db_type"],
        "active_type": "mysql" if is_mysql_ok else "sqlite",
        "mysql_host": cfg["host"],
        "mysql_port": cfg["port"],
        "mysql_user": cfg["user"],
        "mysql_database": cfg["database"],
        "mysql_status": "CONNECTED" if is_mysql_ok else "PENDING_CREDENTIALS / OFFLINE",
        "mysql_message": ping_msg,
        "sqlite_path": cfg["sqlite_path"]
    }
