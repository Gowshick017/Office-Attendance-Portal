
from __future__ import annotations

import hashlib
import json
import shutil
import sqlite3
from datetime import datetime
from pathlib import Path


# This file is located at:
# project_root/backend/database/phase0_stabilize.py
PROJECT_ROOT = Path(__file__).resolve().parents[2]

TIMESTAMP = datetime.now().strftime("%Y%m%d_%H%M%S")
BACKUP_ROOT = PROJECT_ROOT / "private_backups" / f"phase0_{TIMESTAMP}"

DATABASE_FILES = [
    PROJECT_ROOT / "backend/database/attendflow.db",
    PROJECT_ROOT / "backend/database/attendflow_backup.db",
    PROJECT_ROOT / "frontend/data/attendflow.db.bak",
    PROJECT_ROOT / "frontend/data/attendflow_backup.db",
]

JSON_FILES = [
    PROJECT_ROOT / "frontend/data/users.json",
    PROJECT_ROOT / "frontend/data/attendance.json",
    PROJECT_ROOT / "frontend/data/active_session.json",
    PROJECT_ROOT / "backend/database/active_session.json",
    PROJECT_ROOT / "backend/scripts/config.json",
]


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()

    with path.open("rb") as file:
        for chunk in iter(lambda: file.read(1024 * 1024), b""):
            digest.update(chunk)

    return digest.hexdigest()


def inspect_database(db_path: Path) -> dict:
    result = {
        "source": str(db_path.relative_to(PROJECT_ROOT)),
        "exists": db_path.exists(),
    }

    if not db_path.exists():
        return result

    connection = sqlite3.connect(
        f"file:{db_path.as_posix()}?mode=ro",
        uri=True,
    )

    try:
        integrity = connection.execute(
            "PRAGMA integrity_check"
        ).fetchall()

        foreign_key_errors = connection.execute(
            "PRAGMA foreign_key_check"
        ).fetchall()

        tables = connection.execute(
            """
            SELECT name
            FROM sqlite_master
            WHERE type = 'table'
              AND name NOT LIKE 'sqlite_%'
            ORDER BY name
            """
        ).fetchall()

        counts = {}

        for (table_name,) in tables:
            # Table names come from SQLite's own schema.
            quoted_name = '"' + table_name.replace('"', '""') + '"'

            counts[table_name] = connection.execute(
                f"SELECT COUNT(*) FROM {quoted_name}"
            ).fetchone()[0]

        result.update({
            "size_bytes": db_path.stat().st_size,
            "sha256": sha256_file(db_path),
            "integrity_check": [row[0] for row in integrity],
            "foreign_key_violation_count": len(foreign_key_errors),
            "table_counts": counts,
        })

    finally:
        connection.close()

    return result


def backup_database(source: Path, destination: Path) -> dict:
    if not source.exists():
        return {
            "source": str(source),
            "status": "NOT_FOUND",
        }

    destination.parent.mkdir(parents=True, exist_ok=True)

    source_connection = sqlite3.connect(
        f"file:{source.as_posix()}?mode=ro",
        uri=True,
    )

    destination_connection = sqlite3.connect(destination)

    try:
        source_connection.backup(destination_connection)
        destination_connection.commit()
    finally:
        destination_connection.close()
        source_connection.close()

    return {
        "source": str(source.relative_to(PROJECT_ROOT)),
        "backup": str(destination.relative_to(PROJECT_ROOT)),
        "status": "BACKED_UP",
        "sha256": sha256_file(destination),
        "size_bytes": destination.stat().st_size,
    }


def json_record_count(value) -> int | None:
    if isinstance(value, list):
        return len(value)

    if isinstance(value, dict):
        # Common JSON collection keys used by application data files.
        for key in ("users", "attendance", "records", "data"):
            if isinstance(value.get(key), list):
                return len(value[key])

        return len(value)

    return None


def backup_json(source: Path, destination: Path) -> dict:
    if not source.exists():
        return {
            "source": str(source.relative_to(PROJECT_ROOT)),
            "status": "NOT_FOUND",
        }

    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, destination)

    report = {
        "source": str(source.relative_to(PROJECT_ROOT)),
        "backup": str(destination.relative_to(PROJECT_ROOT)),
        "status": "BACKED_UP",
        "sha256": sha256_file(destination),
        "size_bytes": destination.stat().st_size,
    }

    try:
        with source.open("r", encoding="utf-8") as file:
            value = json.load(file)

        report["json_type"] = type(value).__name__
        report["record_count"] = json_record_count(value)
        report["valid_json"] = True

    except Exception as error:
        report["valid_json"] = False
        report["json_error"] = str(error)

    return report


def main():
    print("=" * 65)
    print("ATTENDFLOW AI - PHASE 0 STABILIZATION")
    print("=" * 65)

    BACKUP_ROOT.mkdir(parents=True, exist_ok=False)

    database_reports = []
    json_reports = []

    print("\n[1/4] Inspecting and backing up SQLite databases...")

    for index, source in enumerate(DATABASE_FILES, start=1):
        print(f"\nDatabase {index}: {source.name}")

        inspection = inspect_database(source)
        database_reports.append(inspection)

        if source.exists():
            destination = (
                BACKUP_ROOT
                / "databases"
                / f"{index}_{source.name}"
            )

            backup = backup_database(source, destination)
            inspection["backup_result"] = backup

            print("  Backup: SUCCESS")
            print(
                "  Integrity:",
                inspection.get("integrity_check"),
            )
            print(
                "  Foreign-key violations:",
                inspection.get("foreign_key_violation_count"),
            )
        else:
            print("  File not found; skipped.")

    print("\n[2/4] Backing up JSON and configuration files...")

    for source in JSON_FILES:
        if not source.exists():
            continue

        relative_path = source.relative_to(PROJECT_ROOT)
        destination = BACKUP_ROOT / "files" / relative_path

        report = backup_json(source, destination)
        json_reports.append(report)

        print(
            f"  {relative_path}: {report['status']}"
        )

        if report.get("valid_json") is False:
            print("    WARNING: Invalid JSON.")

    print("\n[3/4] Creating audit report...")

    report = {
        "project": "AttendFlow AI",
        "created_at": datetime.now().isoformat(),
        "project_root": str(PROJECT_ROOT),
        "backup_directory": str(BACKUP_ROOT),
        "database_reports": database_reports,
        "json_reports": json_reports,
        "important_note": (
            "This report does not merge databases or modify source records. "
            "Review differences before any reconciliation."
        ),
    }

    report_path = BACKUP_ROOT / "phase0_audit_report.json"

    with report_path.open("w", encoding="utf-8") as file:
        json.dump(report, file, indent=4, ensure_ascii=False)

    print("\n[4/4] Completed.")
    print(f"\nBackup directory:\n{BACKUP_ROOT}")
    print(f"\nAudit report:\n{report_path}")

    print("\nOriginal databases were not modified.")
    print("Do not delete any original database until reconciliation is approved.")


if __name__ == "__main__":
    main()
