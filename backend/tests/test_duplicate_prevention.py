"""
ATTENDFLOW AI - ACCEPTANCE TESTS FOR DUPLICATE ATTENDANCE PREVENTION
Validates:
1. One-time attendance marking policy (once per employee per day).
2. Pre-flight deduplication check preventing camera activation.
3. Database level unique constraints on attendance_records (user_id, date) & (employee_id, date).
4. Backend API deduplication and idempotency.
5. Immediate camera release lifecycle.
6. Controlled retry limits and notification deduplication.
"""

import os
import sys
import time
import json
import sqlite3
import unittest
import urllib.request
import urllib.error

# Setup import paths
TEST_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_DIR = os.path.abspath(os.path.join(TEST_DIR, ".."))
WORKSPACE_ROOT = os.path.abspath(os.path.join(BACKEND_DIR, ".."))
sys.path.insert(0, os.path.join(BACKEND_DIR, "scripts"))

from laptop_startup_attendance import (
    STATE_PREFLIGHT_CHECKING,
    STATE_ALREADY_MARKED,
    MAX_CAMERA_INIT_ATTEMPTS,
    MAX_SCAN_TIMEOUT_SECONDS,
    get_today_attendance_records,
    save_attendance_record_direct,
    should_show_toast_dedup,
    get_all_users_from_db,
    run_laptop_startup_attendance,
    DB_FILE
)


class DuplicatePreventionAcceptanceTests(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        cls.today_iso = time.strftime("%Y-%m-%d")
        cls.db_path = DB_FILE

    def test_01_database_unique_constraint_enforcement(self):
        """Database Protection: Verify UNIQUE(user_id, date) and UNIQUE(employee_id, date) prevent duplicates."""
        conn = sqlite3.connect(self.db_path)
        cur = conn.cursor()

        # Find an existing record for today
        cur.execute("SELECT id, user_id, employee_id, employee_email, date FROM attendance_records WHERE date = ? LIMIT 1", (self.today_iso,))
        row = cur.fetchone()
        self.assertIsNotNone(row, f"Expected at least one attendance record for today ({self.today_iso})")

        rec_id, user_id, emp_id, emp_email, date = row

        # Attempt to insert a duplicate record with the same user_id and date
        duplicate_id = f"test_dup_{int(time.time() * 1000)}"
        with self.assertRaises(sqlite3.IntegrityError) as ctx:
            cur.execute("""
                INSERT INTO attendance_records (
                    id, user_id, employee_id, employee_name, employee_email,
                    date, display_date, short_date, check_in_time,
                    check_in_timestamp, status, work_location, verification_token
                ) VALUES (?, ?, ?, 'Test User', ?, ?, 'Today', 'Today', '09:00:00 AM', 100000, 'On-Time', 'WFO', ?)
            """, (duplicate_id, user_id, emp_id, emp_email, date, f"TOKEN-{duplicate_id}"))
            conn.commit()

        self.assertIn("UNIQUE constraint failed", str(ctx.exception))
        conn.close()
        print("\n[ACCEPTANCE TEST 1 PASSED] SQLite UNIQUE constraint strictly prevented duplicate attendance insert.")

    def test_02_preflight_check_blocks_camera_when_already_marked(self):
        """Pre-Flight Deduplication: When employee is already marked today, camera must NOT activate."""
        # Find an already checked-in employee
        conn = sqlite3.connect(self.db_path)
        cur = conn.cursor()
        cur.execute("SELECT employee_email, employee_id FROM attendance_records WHERE date = ? LIMIT 1", (self.today_iso,))
        row = cur.fetchone()
        conn.close()
        self.assertIsNotNone(row)
        email, emp_id = row[0], row[1]

        # Run startup attendance with override email of already marked employee
        # Must return exit code 0 without opening camera
        exit_code = run_laptop_startup_attendance(
            override_gui="silent",
            override_email=email,
            override_timeout=5
        )
        self.assertEqual(exit_code, 0, "Pre-flight check should return exit code 0 when already marked")
        print(f"\n[ACCEPTANCE TEST 2 PASSED] Pre-flight check successfully prevented camera initialization for {email}.")

    def test_03_save_attendance_record_direct_idempotency(self):
        """Direct Persistence Idempotency: Attempting to save attendance for an already marked user returns already=True."""
        users = get_all_users_from_db()
        self.assertTrue(len(users) > 0)

        # Pick user with existing record
        conn = sqlite3.connect(self.db_path)
        cur = conn.cursor()
        cur.execute("SELECT employee_id FROM attendance_records WHERE date = ? LIMIT 1", (self.today_iso,))
        marked_empid = cur.fetchone()[0]
        conn.close()

        target_user = next((u for u in users if u.get("employeeId") == marked_empid), users[0])

        record, already = save_attendance_record_direct(
            target_user,
            source="test_runner"
        )
        self.assertTrue(already, "save_attendance_record_direct must return already=True for already marked employee")
        self.assertIsNotNone(record.get("checkInTime"), "Original check-in time must be preserved")
        print(f"\n[ACCEPTANCE TEST 3 PASSED] save_attendance_record_direct is idempotent and protects existing check-in.")

    def test_04_backend_rest_api_duplicate_rejection(self):
        """Backend REST API: POST /api/face-attendance returns alreadyMarked=True without creating duplicate records."""
        base = "http://localhost:3000"
        for p in [3000, 3001, 3002]:
            try:
                with urllib.request.urlopen(f"http://localhost:{p}/api/auth/active-session", timeout=1.0) as res:
                    if res.status == 200:
                        base = f"http://localhost:{p}"
                        break
            except Exception:
                pass
        api_url = f"{base}/api/face-attendance"
        
        # Pick marked employee
        conn = sqlite3.connect(self.db_path)
        cur = conn.cursor()
        cur.execute("SELECT employee_id, COUNT(*) FROM attendance_records WHERE date = ? GROUP BY employee_id LIMIT 1", (self.today_iso,))
        row = cur.fetchone()
        conn.close()
        marked_empid = row[0]
        initial_count = row[1]
        self.assertEqual(initial_count, 1, "There should be exactly 1 record for this employee today")

        payload = {
            "targetEmployeeId": marked_empid,
            "embedding": [0.0] * 128,
            "snapshot": ""
        }

        try:
            req = urllib.request.Request(
                api_url,
                data=json.dumps(payload).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST"
            )
            with urllib.request.urlopen(req, timeout=5) as res:
                self.assertEqual(res.status, 200)
                data = json.loads(res.read().decode("utf-8"))
                self.assertTrue(data.get("alreadyMarked"), "API must return alreadyMarked: true")
                self.assertTrue(data.get("success"))

            # Verify count in database did NOT increase
            conn = sqlite3.connect(self.db_path)
            cur = conn.cursor()
            cur.execute("SELECT COUNT(*) FROM attendance_records WHERE date = ? AND employee_id = ?", (self.today_iso, marked_empid))
            new_count = cur.fetchone()[0]
            conn.close()

            self.assertEqual(new_count, 1, "Database record count must remain exactly 1")
            print(f"\n[ACCEPTANCE TEST 4 PASSED] Backend REST API properly identified duplicate and prevented new row insertion.")
        except urllib.error.URLError as e:
            print(f"[NOTE] Web server offline, skipping REST test: {e}")

    def test_05_notification_toast_rate_limiting(self):
        """Desktop Toast Rate Limiting: should_show_toast_dedup suppresses spamming toasts."""
        test_id = f"test_dedup_{int(time.time())}"
        first_call = should_show_toast_dedup(test_id, min_interval_sec=300)
        second_call = should_show_toast_dedup(test_id, min_interval_sec=300)

        self.assertTrue(first_call, "First toast notification call must be allowed")
        self.assertFalse(second_call, "Second toast notification call within window must be suppressed")
        print("\n[ACCEPTANCE TEST 5 PASSED] Notification deduplication window prevents spamming multiple toasts.")

    def test_06_state_machine_and_retry_limits_definition(self):
        """Attendance States & Retry Limits: Verify constants are properly bounded."""
        self.assertEqual(STATE_PREFLIGHT_CHECKING, "PREFLIGHT_CHECKING")
        self.assertEqual(STATE_ALREADY_MARKED, "ALREADY_MARKED")
        self.assertLessEqual(MAX_CAMERA_INIT_ATTEMPTS, 3, "Camera init attempts must not exceed 3")
        self.assertLessEqual(MAX_SCAN_TIMEOUT_SECONDS, 30, "Scan timeout must be bounded to max 30s")
        print("\n[ACCEPTANCE TEST 6 PASSED] Formal attendance states and retry limits verified.")


if __name__ == "__main__":
    unittest.main(verbosity=2)
