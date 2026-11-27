"""
Verification script specifically for Gowshick's identification and laptop startup workflow.
Ensures that T S Gowshick (TT-7821) is accurately identified, never confused with Kavitha R,
and that the laptop startup agent and dashboard correctly link his identity.
"""

import os
import sys
import time
import json
import sqlite3
import unittest
import urllib.request

TEST_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_DIR = os.path.abspath(os.path.join(TEST_DIR, ".."))
SCRIPTS_DIR = os.path.join(BACKEND_DIR, "scripts")
sys.path.insert(0, SCRIPTS_DIR)

from face_engine import (
    find_matching_employee,
    calculate_cosine_similarity
)
from laptop_startup_attendance import (
    run_laptop_startup_attendance,
    get_all_users_from_db,
    DB_FILE
)

def get_base_url():
    for port in [3000, 3001, 3002]:
        u = f"http://localhost:{port}"
        try:
            req = urllib.request.Request(f"{u}/api/auth/active-session", headers={"User-Agent": "Test/1.0"})
            with urllib.request.urlopen(req, timeout=1.0) as resp:
                if resp.status == 200:
                    return u
        except Exception:
            pass
    return "http://localhost:3000"

BASE_URL = get_base_url()

class TestGowshickIdentification(unittest.TestCase):

    def setUp(self):
        self.db_path = DB_FILE
        # Load Gowshick's enrolled embedding from SQLite face_biometrics
        conn = sqlite3.connect(self.db_path)
        cur = conn.cursor()
        cur.execute("""
            SELECT u.id, u.name, u.email, u.employee_id, u.avatar, fb.embedding
            FROM users u
            JOIN face_biometrics fb ON u.id = fb.user_id AND fb.is_primary = 1
            WHERE u.employee_id = 'TT-7821' OR LOWER(u.email) = 'gowshick@triviktech.com'
        """)
        row = cur.fetchone()
        conn.close()
        self.assertIsNotNone(row, "Gowshick must be enrolled in SQLite")
        self.u_id, self.u_name, self.u_email, self.u_empid, self.u_avatar, emb_str = row
        self.embedding = json.loads(emb_str)
        self.assertEqual(len(self.embedding), 512)

    def test_01_biometric_engine_identifies_gowshick_not_kavitha(self):
        """1:N Match must return T S Gowshick with > 80% confidence, NOT Kavitha R."""
        matched_user, sim = find_matching_employee(self.embedding, threshold=0.70)
        self.assertIsNotNone(matched_user, "Must match registered Gowshick profile")
        self.assertEqual(matched_user["name"], "T S Gowshick")
        self.assertEqual(matched_user["employeeId"], "TT-7821")
        self.assertEqual(matched_user["email"], "gowshick@triviktech.com")
        self.assertNotEqual(matched_user["name"], "Kavitha R")
        self.assertNotEqual(matched_user["employeeId"], "TT-8195")
        self.assertGreaterEqual(sim, 0.80)
        print(f"\n[GOWSHICK MATCH] Identified {matched_user['name']} ({matched_user['employeeId']}) at {sim*100:.1f}% confidence.")

    def test_02_face_attendance_api_marks_gowshick_and_sets_active_session(self):
        """POST /api/face-attendance must record attendance for Gowshick and update session."""
        req = urllib.request.Request(
            f"{BASE_URL}/api/face-attendance",
            data=json.dumps({
                "embedding": self.embedding,
                "snapshot": self.u_avatar,
                "latitude": 13.03754,
                "longitude": 77.53582
            }).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST"
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            self.assertTrue(data.get("success"))
            emp = data.get("employee", {})
            self.assertEqual(emp.get("name"), "T S Gowshick")
            self.assertEqual(emp.get("employeeId"), "TT-7821")
            self.assertNotEqual(emp.get("name"), "Kavitha R")

        # Now check GET /api/auth/active-session
        req_session = urllib.request.Request(f"{BASE_URL}/api/auth/active-session", method="GET")
        with urllib.request.urlopen(req_session, timeout=10) as resp_s:
            s_data = json.loads(resp_s.read().decode("utf-8"))
            self.assertTrue(s_data.get("authenticated"))
            emp_s = s_data.get("employee") or s_data.get("user")
            self.assertIsNotNone(emp_s)
            self.assertEqual(emp_s.get("name"), "T S Gowshick")
            self.assertEqual(emp_s.get("employeeId"), "TT-7821")
            self.assertNotEqual(emp_s.get("name"), "Kavitha R")
            self.assertIsNotNone(emp_s.get("avatar"))
            print(f"\n[ACTIVE SESSION CONFIRMED] Name: {emp_s.get('name')}, Avatar length: {len(emp_s.get('avatar'))} chars.")

    def test_03_duplicate_check_prevents_second_record(self):
        """Repeated submission must not create duplicate record in database."""
        req = urllib.request.Request(
            f"{BASE_URL}/api/face-attendance",
            data=json.dumps({
                "embedding": self.embedding,
                "snapshot": self.u_avatar,
                "latitude": 13.03754,
                "longitude": 77.53582
            }).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST"
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            self.assertTrue(data.get("alreadyMarked"))

        conn = sqlite3.connect(self.db_path)
        cur = conn.cursor()
        today = time.strftime("%Y-%m-%d")
        cur.execute("SELECT COUNT(*) FROM attendance_records WHERE date = ? AND employee_id = 'TT-7821'", (today,))
        count = cur.fetchone()[0]
        self.assertEqual(count, 1)
        conn.close()
        print(f"\n[DUPLICATE PREVENTION CONFIRMED] Exactly 1 record in database for Gowshick today.")

    def test_04_preflight_check_blocks_camera_for_gowshick(self):
        """Laptop startup agent pre-flight check recognizes Gowshick already checked in and does NOT activate camera."""
        exit_code = run_laptop_startup_attendance(
            override_gui="silent",
            override_email="gowshick@triviktech.com",
            override_timeout=5
        )
        self.assertEqual(exit_code, 0)
        print(f"\n[STARTUP AGENT PREFLIGHT PASSED] Camera initialization prevented since Gowshick already marked.")


if __name__ == "__main__":
    unittest.main(verbosity=2)
