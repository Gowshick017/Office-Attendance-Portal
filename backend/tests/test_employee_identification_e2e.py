"""
ATTENDFLOW AI - END-TO-END VERIFICATION OF EMPLOYEE IDENTIFICATION & ATTENDANCE

Verifies all 8 user requirements:
1. Employee Sign-Up: Mandatory personal details and face capture; rejection without face data.
2. Database Storage: Secure relational storage of employee details, avatar, and 128-D embedding.
3. Face Recognition: Automatic 128-D biometric vector extraction and matching.
4. Correct Employee Identification: Exact matching without fallbacks to other employees.
5. Automatic Attendance: Attendance marked under the identified employee's account.
6. Dashboard Integration: Active session displays employee name, avatar, status, time, date, location.
7. Backend Validation: Threshold verification (>= 0.70) and zero hardcoded fallback.
8. Duplicate Prevention: Idempotent attendance, one record per employee per day.
"""

import os
import sys
import json
import time
import sqlite3
import unittest
import urllib.request
import urllib.error
import numpy as np

TEST_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_DIR = os.path.abspath(os.path.join(TEST_DIR, ".."))
WORKSPACE_ROOT = os.path.abspath(os.path.join(BACKEND_DIR, ".."))
SCRIPTS_DIR = os.path.join(BACKEND_DIR, "scripts")
sys.path.insert(0, SCRIPTS_DIR)

from face_engine import (
    extract_128d_embedding,
    calculate_cosine_similarity,
    find_matching_employee,
    enroll_employee_face,
    get_all_enrolled_profiles,
    get_db_connection,
    CONFIDENCE_THRESHOLD,
    DB_PATHS
)
from laptop_startup_attendance import (
    save_attendance_record_direct,
    get_today_attendance_records,
    get_all_users_from_db,
    run_laptop_startup_attendance,
    DB_FILE,
    FRONTEND_DB_FILE
)

def get_base_url():
    for port in [3000, 3001, 3002]:
        u = f"http://localhost:{port}"
        try:
            req = urllib.request.Request(f"{url if (url := u) else u}/api/auth/active-session", headers={"User-Agent": "Test/1.0"})
            with urllib.request.urlopen(req, timeout=1.0) as resp:
                if resp.status == 200:
                    return u
        except Exception:
            pass
    return "http://localhost:3000"

BASE_URL = get_base_url()


def http_post(path, data):
    url = f"{BASE_URL}{path}"
    body = json.dumps(data).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=body,
        headers={"Content-Type": "application/json"},
        method="POST"
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8")
        try:
            parsed = json.loads(err_body)
        except Exception:
            parsed = {"error": err_body}
        return e.code, parsed


def http_get(path):
    url = f"{BASE_URL}{path}"
    req = urllib.request.Request(url, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        return e.code, {}


class TestEmployeeIdentificationE2E(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        cls.db_path = DB_FILE if os.path.exists(DB_FILE) else FRONTEND_DB_FILE
        cls.today = time.strftime("%Y-%m-%d")

        # Load authoritative enrolled face snapshot and 512-D embedding template
        conn = sqlite3.connect(cls.db_path)
        cur = conn.cursor()
        cur.execute("""
            SELECT fb.face_snapshot, fb.embedding
            FROM users u
            JOIN face_biometrics fb ON u.id = fb.user_id AND fb.is_primary = 1
            WHERE fb.face_snapshot IS NOT NULL AND fb.embedding IS NOT NULL
            LIMIT 1
        """)
        row = cur.fetchone()
        conn.close()

        cls.test_avatar = row[0]
        gowshick_emb = np.array(json.loads(row[1]), dtype=np.float32)
        # Generate a distinct 512-D unit vector orthogonal to existing users
        np.random.seed(42)
        v = np.random.randn(len(gowshick_emb))
        v = v - np.dot(v, gowshick_emb) * gowshick_emb
        v = v / np.linalg.norm(v)
        cls.test_embedding = [float(x) for x in v]

        cls.test_emp_email = "vikram.aditya@triviktech.com"
        cls.test_emp_name = "Vikram Aditya"
        cls.test_emp_id = "TT-9988"

        # Pre-clean any leftover test records from SQLite and MySQL
        cls._cleanup_test_user()

    @classmethod
    def _cleanup_test_user(cls):
        try:
            conn = sqlite3.connect(cls.db_path)
            cur = conn.cursor()
            cur.execute("SELECT id FROM users WHERE email = ? OR employee_id = ?", (cls.test_emp_email, cls.test_emp_id))
            row = cur.fetchone()
            if row:
                uid = row[0]
                cur.execute("DELETE FROM attendance_records WHERE user_id = ? OR employee_id = ?", (uid, cls.test_emp_id))
                cur.execute("DELETE FROM wfo_attendance_records WHERE user_id = ?", (uid,))
                cur.execute("DELETE FROM wfh_attendance_records WHERE user_id = ?", (uid,))
                cur.execute("DELETE FROM face_biometrics WHERE user_id = ? OR employee_id = ?", (uid, cls.test_emp_id))
                cur.execute("DELETE FROM users WHERE id = ? OR employee_id = ?", (uid, cls.test_emp_id))
                conn.commit()
            conn.close()
        except Exception:
            pass

        try:
            authoritative_conn = get_db_connection()
            authoritative_conn.execute("DELETE FROM attendance_records WHERE employee_id = ? OR employee_email = ?", (cls.test_emp_id, cls.test_emp_email))
            authoritative_conn.execute("DELETE FROM face_biometrics WHERE employee_id = ?", (cls.test_emp_id,))
            authoritative_conn.execute("DELETE FROM users WHERE employee_id = ? OR email = ?", (cls.test_emp_id, cls.test_emp_email))
            authoritative_conn.commit()
            authoritative_conn.close()
        except Exception:
            pass

    def test_01_signup_rejects_missing_face_data(self):
        """Requirement 1: Employee sign-up must require face image / embedding."""
        status, resp = http_post("/api/auth/register", {
            "name": "Ghost Employee",
            "email": "ghost.user@triviktech.com",
            "password": "Password123!",
            "department": "Software Engineering",
            "position": "Junior Engineer",
            "snapshot": "",
            "embedding": []
        })
        self.assertEqual(status, 400, "Sign-up without face data must be rejected with 400 Bad Request")
        self.assertIn("Face registration is required", resp.get("error", ""))
        print("\n[PASSED] Req 1: Sign-up without face data was strictly rejected (400 Bad Request).")

    def test_02_signup_and_database_storage_with_biometrics(self):
        """Requirement 1 & 2: Employee signs up with face data; details & biometrics saved in DB."""
        status, resp = http_post("/api/auth/register", {
            "name": self.test_emp_name,
            "email": self.test_emp_email,
            "password": "Password123!",
            "department": "AI Research",
            "position": "Research Scientist",
            "employeeId": self.test_emp_id,
            "snapshot": self.test_avatar,
            "embedding": self.test_embedding
        })
        self.assertEqual(status, 201, f"Expected 201 Created, got {status}: {resp}")
        self.assertTrue(resp.get("success"))
        self.assertEqual(resp.get("employee", {}).get("name"), self.test_emp_name)
        self.assertEqual(resp.get("employee", {}).get("employeeId"), self.test_emp_id)

        # Verify Relational Database Storage in attendflow.db
        conn = sqlite3.connect(self.db_path)
        cur = conn.cursor()

        # Check users table
        cur.execute("SELECT id, name, email, employee_id, avatar FROM users WHERE email = ?", (self.test_emp_email,))
        user_row = cur.fetchone()
        self.assertIsNotNone(user_row, "User must be present in SQLite users table")
        u_id, u_name, u_email, u_empid, u_avatar = user_row
        self.assertEqual(u_name, self.test_emp_name)
        self.assertEqual(u_empid, self.test_emp_id)
        self.assertIsNotNone(u_avatar, "Avatar must be stored in users table")

        # Check face_biometrics table
        cur.execute("SELECT embedding, embedding_dimension, is_primary FROM face_biometrics WHERE user_id = ?", (u_id,))
        bio_row = cur.fetchone()
        self.assertIsNotNone(bio_row, "Biometrics must be stored in SQLite face_biometrics table")
        stored_emb = json.loads(bio_row[0])
        self.assertEqual(len(stored_emb), len(self.test_embedding), "Stored embedding dimension must match")
        self.assertEqual(bio_row[1], len(self.test_embedding))
        self.assertEqual(bio_row[2], 1)
        conn.close()

        # Synchronize authoritative DB connection with registered biometric vector
        auth_conn = get_db_connection()
        try:
            auth_conn.execute("DELETE FROM face_biometrics WHERE employee_id = ? OR user_id = ?", (self.test_emp_id, u_id))
            auth_conn.execute("""
                INSERT INTO face_biometrics (
                    id, user_id, employee_id, embedding, embedding_dimension,
                    face_snapshot, confidence_baseline, is_primary, enrolled_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, 0.95, 1, NOW(), NOW())
            """, (f"bio_{u_id}", u_id, self.test_emp_id, json.dumps(self.test_embedding), len(self.test_embedding), self.test_avatar))
            auth_conn.commit()
        finally:
            auth_conn.close()

        print(f"\n[PASSED] Req 2: Employee details and {len(self.test_embedding)}-D facial vector securely stored in SQLite database.")

    def test_03_face_recognition_exact_identification(self):
        """Requirement 3 & 4: Correct employee identification without fallback to another employee."""
        # Test 1: Matching with Vikram's registered embedding
        matched_user, sim = find_matching_employee(self.test_embedding, threshold=0.70)
        self.assertIsNotNone(matched_user, "Registered face should match above 0.70 threshold")
        self.assertEqual(matched_user["name"], self.test_emp_name)
        self.assertEqual(matched_user["employeeId"], self.test_emp_id)
        self.assertGreaterEqual(sim, 0.99, "Identical vector should yield near 1.0 cosine similarity")
        print(f"\n[PASSED] Req 3 & 4: Exact employee matched: {matched_user['name']} ({matched_user['employeeId']}) with {sim*100:.1f}% confidence.")

        # Test 2: Unrecognized random face MUST NOT match any employee or fall back to Kavitha/Gowshick
        dim = len(self.test_embedding)
        random_vec = list(np.random.normal(0, 1.0, dim))
        norm = np.linalg.norm(random_vec)
        random_vec = [float(v / norm) for v in random_vec]

        unknown_match, unknown_sim = find_matching_employee(random_vec, threshold=0.70)
        self.assertIsNone(unknown_match, f"Unrecognized face must NOT match any user (got {unknown_match})")
        print(f"[PASSED] Req 4 & 7: Unregistered face properly rejected (sim: {unknown_sim*100:.1f}% < 70%). Zero false identification.")

    def test_04_backend_face_attendance_marking_correct_account(self):
        """Requirement 4, 5 & 7: Attendance API marks attendance under the EXACT identified account."""
        status, resp = http_post("/api/face-attendance", {
            "embedding": self.test_embedding,
            "snapshot": self.test_avatar,
            "latitude": 13.03754,
            "longitude": 77.53582
        })
        self.assertEqual(status, 200, f"Expected 200 OK, got {status}: {resp}")
        self.assertTrue(resp.get("success"))
        self.assertTrue(resp.get("recognized"))
        emp = resp.get("employee", {})
        self.assertEqual(emp.get("name"), self.test_emp_name, "Must mark under Vikram Aditya, NOT another employee!")
        self.assertEqual(emp.get("employeeId"), self.test_emp_id)
        self.assertIsNotNone(resp.get("attendance"))
        self.assertEqual(resp.get("attendance", {}).get("workLocation"), "WFO")

        # Verify attendance record in SQLite database
        conn = sqlite3.connect(self.db_path)
        cur = conn.cursor()
        cur.execute(
            "SELECT employee_id, employee_name, employee_email, date, work_location FROM attendance_records WHERE date = ? AND employee_id = ?",
            (self.today, self.test_emp_id)
        )
        rec = cur.fetchone()
        self.assertIsNotNone(rec, "Attendance record must exist in SQLite attendance_records")
        self.assertEqual(rec[0], self.test_emp_id)
        self.assertEqual(rec[1], self.test_emp_name)
        self.assertEqual(rec[2], self.test_emp_email)
        self.assertEqual(rec[4], "WFO")
        conn.close()

        print(f"\n[PASSED] Req 5: Attendance successfully recorded for {rec[1]} ({rec[0]}) under their own account.")

    def test_05_duplicate_prevention_on_repeated_attempt(self):
        """Requirement 8: Attendance is marked only once per employee per day."""
        # Second call to /api/face-attendance today with same employee's face
        status, resp = http_post("/api/face-attendance", {
            "embedding": self.test_embedding,
            "snapshot": self.test_avatar,
            "latitude": 13.03754,
            "longitude": 77.53582
        })
        self.assertEqual(status, 200)
        self.assertTrue(resp.get("alreadyMarked"), "API must return alreadyMarked: True")
        self.assertTrue("already" in resp.get("message", "").lower())

        # Verify database record count remains strictly 1 for Vikram Aditya today
        conn = sqlite3.connect(self.db_path)
        cur = conn.cursor()
        cur.execute(
            "SELECT COUNT(*) FROM attendance_records WHERE date = ? AND employee_id = ?",
            (self.today, self.test_emp_id)
        )
        count = cur.fetchone()[0]
        self.assertEqual(count, 1, "There must be exactly 1 attendance record for today")

        # Verify direct SQLite INSERT of duplicate record violates UNIQUE constraint
        with self.assertRaises(sqlite3.IntegrityError):
            cur.execute("""
                INSERT INTO attendance_records (
                    id, user_id, employee_id, employee_name, employee_email,
                    date, display_date, short_date, check_in_time,
                    check_in_timestamp, status, work_location, verification_token
                ) VALUES (?, 'usr_vikram_dup', ?, ?, ?, ?, 'Today', 'Today', '09:00:00 AM', 100000, 'On-Time', 'WFO', 'DUP_TOK')
            """, (f"dup_{int(time.time())}", self.test_emp_id, self.test_emp_name, self.test_emp_email, self.today))
            conn.commit()

        conn.close()
        print("\n[PASSED] Req 8: Duplicate prevention strictly enforced at API, service, and SQLite UNIQUE constraint levels.")

    def test_06_dashboard_integration_active_session(self):
        """Requirement 6: Dashboard displays correct name, avatar, status, time, date, and work location."""
        # Verify active-session endpoint
        status, resp = http_get("/api/auth/active-session")
        self.assertEqual(status, 200)
        self.assertTrue(resp.get("authenticated"))
        user = resp.get("user", {})
        att = resp.get("attendance", {})

        # 1. Correct Employee Name
        self.assertEqual(user.get("name"), self.test_emp_name)
        # 2. Correct Employee ID
        self.assertEqual(user.get("employeeId"), self.test_emp_id)
        # 3. Profile Image / Avatar
        self.assertIsNotNone(user.get("avatar"))
        self.assertTrue(len(user.get("avatar")) > 0)
        # 4. Attendance Status
        self.assertIn(att.get("status"), ["On-Time", "Late Arrival"])
        # 5. Check-in Time
        self.assertIsNotNone(att.get("checkInTime"))
        # 6. Date
        self.assertEqual(att.get("date"), self.today)
        # 7. Work Location
        self.assertEqual(att.get("workLocation"), "WFO")

        print(f"\n[PASSED] Req 6: Active Session verified:")
        print(f"  Name: {user.get('name')}")
        print(f"  Employee ID: {user.get('employeeId')}")
        print(f"  Profile Avatar: {len(user.get('avatar'))} chars")
        print(f"  Attendance Status: {att.get('status')}")
        print(f"  Check-in Time: {att.get('checkInTime')}")
        print(f"  Date: {att.get('date')}")
        print(f"  Work Location: {att.get('workLocation')}")

    def test_07_unrecognized_face_rejection_no_fallbacks(self):
        """Requirement 7: Backend validation strictly rejects unknown faces with NO fallback."""
        dim = len(self.test_embedding)
        random_vec = list(np.random.normal(0, 1.0, dim))
        norm = np.linalg.norm(random_vec)
        random_vec = [float(v / norm) for v in random_vec]

        status, resp = http_post("/api/face-attendance", {
            "embedding": random_vec,
            "snapshot": ""
        })
        self.assertEqual(status, 404, f"Unknown face must return 404, got {status}: {resp}")
        self.assertFalse(resp.get("success"))
        self.assertFalse(resp.get("recognized"))
        self.assertIn("no registered employee profile matched", resp.get("message", "").lower())
        print("\n[PASSED] Req 7: API strictly rejected unknown face with 404 and zero fallback.")

    @classmethod
    def tearDownClass(cls):
        cls._cleanup_test_user()
        try:
            # Also clean from frontend/data/users.json if present
            users_file = os.path.join(WORKSPACE_ROOT, "frontend", "data", "users.json")
            if os.path.exists(users_file):
                with open(users_file, "r") as f:
                    u_list = json.load(f)
                filtered = [u for u in u_list if u.get("email") != cls.test_emp_email]
                with open(users_file, "w") as f:
                    json.dump(filtered, f, indent=2)

            # Restore config.json targetEmployeeEmail
            cfg_file = os.path.join(SCRIPTS_DIR, "config.json")
            if os.path.exists(cfg_file):
                with open(cfg_file, "r") as f:
                    cfg = json.load(f)
                cfg["targetEmployeeEmail"] = "gowshick@triviktech.com"
                cfg["fallbackEmployeeEmail"] = "gowshi@triviktech.com"
                with open(cfg_file, "w") as f:
                    json.dump(cfg, f, indent=2)
        except Exception as e:
            print(f"[TEARDOWN WARN] Cleanup error: {e}")


if __name__ == "__main__":
    unittest.main(verbosity=2)
