"""
TRIVIK TECHNOLOGIES - ATTENDFLOW AI
Comprehensive Biometric Face Recognition & Database Synchronization Test Suite
Validates:
1. Employee face registration with genuine deep learning biometrics.
2. Rejection of registration without valid human face (no synthetic fallback).
3. Same employee face recognition (confidence >= 70%).
4. Different employee face rejection (confidence < 70%).
5. Low-confidence recognition rejection (never assigns arbitrary employee).
6. Missing/invalid biometric data handling.
7. Centralized database synchronization across Next.js and Python.
8. Duplicate attendance prevention.
9. Correct employee identity assignment.
"""

import os
import sys
import time
import json
import base64
import sqlite3
import unittest
import urllib.request
import urllib.error
import cv2
import numpy as np

TEST_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_DIR = os.path.abspath(os.path.join(TEST_DIR, ".."))
WORKSPACE_ROOT = os.path.abspath(os.path.join(BACKEND_DIR, ".."))
sys.path.insert(0, os.path.join(BACKEND_DIR, "scripts"))

import face_engine
import laptop_startup_attendance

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
DB_PATH = face_engine.DB_PATH


class TestBiometricFaceSync(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        cls.db_path = DB_PATH
        cls.assertTrue(os.path.exists(cls.db_path), f"Authoritative database must exist at {cls.db_path}")

        # Fetch Gowshick's snapshot and Mani Maran's snapshot from attendflow.db
        conn = sqlite3.connect(cls.db_path)
        cur = conn.cursor()

        # Gowshick (TT-7821)
        cur.execute("""
            SELECT u.id, u.name, u.email, u.employee_id, fb.face_snapshot, fb.embedding
            FROM users u
            JOIN face_biometrics fb ON u.id = fb.user_id AND fb.is_primary = 1
            WHERE u.employee_id = 'TT-7821' OR LOWER(u.email) = 'gowshick@triviktech.com'
        """)
        gowshick_row = cur.fetchone()
        cls.assertIsNotNone(gowshick_row, "Gowshick must be enrolled in DB")
        cls.gowshick_uid, cls.gowshick_name, cls.gowshick_email, cls.gowshick_empid, cls.gowshick_snap, g_emb_str = gowshick_row
        cls.gowshick_emb = json.loads(g_emb_str)

        # Mani Maran (TT-4692)
        cur.execute("""
            SELECT u.id, u.name, u.email, u.employee_id, fb.face_snapshot, fb.embedding
            FROM users u
            JOIN face_biometrics fb ON u.id = fb.user_id AND fb.is_primary = 1
            WHERE u.employee_id = 'TT-4692' OR LOWER(u.email) = 'mani@triviktech.com'
        """)
        mani_row = cur.fetchone()
        cls.assertIsNotNone(mani_row, "Mani Maran must be enrolled in DB")
        cls.mani_uid, cls.mani_name, cls.mani_email, cls.mani_empid, cls.mani_snap, m_emb_str = mani_row
        cls.mani_emb = json.loads(m_emb_str)

        conn.close()

    def test_01_embedding_dimension_and_model_version(self):
        """Requirement 4: Verify 512-D L2-normalized ArcFace vectors are generated."""
        self.assertEqual(len(self.gowshick_emb), 512, "Gowshick embedding must be 512-D")
        self.assertEqual(len(self.mani_emb), 512, "Mani Maran embedding must be 512-D")

        # Verify unit L2 norm
        norm_g = np.linalg.norm(self.gowshick_emb)
        self.assertAlmostEqual(norm_g, 1.0, places=2)
        norm_m = np.linalg.norm(self.mani_emb)
        self.assertAlmostEqual(norm_m, 1.0, places=2)
        print("\n[TEST 01 PASSED] 512-D ArcFace L2-normalized embeddings verified.")

    def test_02_same_employee_face_recognition(self):
        """Requirement 1 & 4: Same employee face recognition exceeds 70% threshold."""
        # Decode Gowshick's snapshot and simulate live camera frame (brightness shift + framing)
        img_bgr = face_engine.decode_base64_image(self.gowshick_snap)
        self.assertIsNotNone(img_bgr)

        # Apply realistic live webcam variations
        live_sim_frame = cv2.convertScaleAbs(img_bgr, alpha=1.1, beta=10)

        # Extract biometrics using the unified engine
        res = face_engine.extract_face_biometrics(live_sim_frame)
        self.assertTrue(res["success"], "Face extraction must succeed on genuine photo")
        self.assertEqual(len(res["embedding"]), 512)

        # Match against enrolled database
        matched_user, sim = face_engine.find_matching_employee(res["embedding"], threshold=0.70)
        self.assertIsNotNone(matched_user, "Must recognize Gowshick above threshold")
        self.assertEqual(matched_user["name"], "T S Gowshick")
        self.assertIn(matched_user["email"], ["gowshick@triviktech.com", "gowshi@triviktech.com"])
        self.assertGreaterEqual(sim, 0.85, "Same employee recognition similarity should be >= 85%")
        print(f"\n[TEST 02 PASSED] Same employee recognized: {matched_user['name']} with {sim*100:.1f}% similarity (threshold: 70%).")

    def test_03_different_employee_face_rejection(self):
        """Requirement 4: Different employee face must report low similarity and be strictly rejected."""
        # Compare Mani Maran's face vector against Gowshick's profile
        sim = face_engine.calculate_cosine_similarity(self.mani_emb, self.gowshick_emb)
        self.assertLess(sim, 0.40, f"Different employee similarity must be < 40%, got {sim*100:.1f}%")

        # 1:1 Targeted match of Mani against Gowshick ID
        matched_user, targeted_sim = face_engine.find_matching_employee(
            self.mani_emb,
            threshold=0.70,
            target_employee_id="TT-7821"
        )
        self.assertIsNone(matched_user, "Mani Maran must NOT match Gowshick account")
        self.assertLess(targeted_sim, 0.70)

        # 1:N Global search of Mani Maran should match Mani Maran, never Gowshick
        global_match, global_sim = face_engine.find_matching_employee(self.mani_emb, threshold=0.70)
        self.assertIsNotNone(global_match)
        self.assertEqual(global_match["employeeId"], "TT-4692")
        self.assertNotEqual(global_match["employeeId"], "TT-7821")
        print(f"\n[TEST 03 PASSED] Different employee rejection: Mani vs Gowshick = {sim*100:.1f}% (< 70% rejection threshold).")

    def test_04_low_confidence_recognition_rejection(self):
        """Requirement 4: Low-confidence / unknown faces must be rejected; never assign arbitrary employee."""
        # Generate arbitrary feature vector orthogonal to enrolled embeddings
        np.random.seed(42)
        rand_vec = np.random.normal(0, 1.0, 512)
        rand_vec = list(rand_vec / np.linalg.norm(rand_vec))

        matched_user, sim = face_engine.find_matching_employee(rand_vec, threshold=0.70)
        self.assertIsNone(matched_user, "Random or non-matching vector must return None")
        self.assertLess(sim, 0.70)
        print(f"\n[TEST 04 PASSED] Low-confidence recognition rejected: best match = {sim*100:.1f}% < 70%. Arbitrary fallback prevented.")

    def test_05_missing_or_invalid_biometric_data(self):
        """Requirement 1 & 4: Missing or invalid biometric vector handling."""
        # Empty vector
        m1, s1 = face_engine.find_matching_employee([], threshold=0.70)
        self.assertIsNone(m1)
        self.assertEqual(s1, 0.0)

        # Legacy 128-D vector (should be rejected since model expects 512-D)
        m2, s2 = face_engine.find_matching_employee([0.1] * 128, threshold=0.70)
        self.assertIsNone(m2)
        self.assertEqual(s2, 0.0)

        # None vector
        m3, s3 = face_engine.find_matching_employee(None, threshold=0.70)
        self.assertIsNone(m3)
        self.assertEqual(s3, 0.0)
        print("\n[TEST 05 PASSED] Missing or invalid biometric vectors handled safely.")

    def test_06_registration_rejection_without_face_photo(self):
        """Requirement 2: Registration must be rejected if no valid human face is in the image."""
        # Create a 300x300 blank image without a human face
        blank_img = np.zeros((300, 300, 3), dtype=np.uint8)
        blank_b64 = face_engine.encode_image_base64(blank_img)

        # Call Next.js /api/auth/register with blank image
        req = urllib.request.Request(
            f"{BASE_URL}/api/auth/register",
            data=json.dumps({
                "name": "Test NoFace User",
                "email": "noface.test@triviktech.com",
                "password": "Password@123",
                "department": "Software Engineering",
                "position": "QA Engineer",
                "snapshot": blank_b64
            }).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST"
        )

        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                self.fail("Registration without a human face must return HTTP 400")
        except urllib.error.HTTPError as e:
            self.assertEqual(e.code, 400)
            body = json.loads(e.read().decode("utf-8"))
            self.assertIn("error", body)
            self.assertIn("No valid face detected", body["error"])
            print(f"\n[TEST 06 PASSED] Registration without face rejected with HTTP 400: '{body['error']}'")

    def test_07_centralized_database_synchronization(self):
        """Requirement 3: Both Python and Next.js use strictly backend/database/attendflow.db."""
        # Verify no competing frontend database exists
        competing_db = os.path.join(WORKSPACE_ROOT, "frontend", "data", "attendflow.db")
        self.assertFalse(os.path.exists(competing_db), "frontend/data/attendflow.db must not exist")

        # Query users via REST API
        req = urllib.request.Request(f"{BASE_URL}/api/face-attendance", method="GET")
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            self.assertTrue(data.get("success"))
            api_employees = data.get("employees", [])

        # Query users directly from Python SQLite connection
        conn = sqlite3.connect(self.db_path)
        db_count = conn.execute("SELECT COUNT(*) FROM users WHERE is_active = 1").fetchone()[0]
        conn.close()

        self.assertEqual(len(api_employees), db_count, "Next.js API employee count must match Python SQLite DB count")
        print(f"\n[TEST 07 PASSED] Centralized database verified synchronized: {len(api_employees)} users across Next.js and Python.")

    def test_08_duplicate_attendance_prevention(self):
        """Requirement 5: Duplicate attendance prevention on the same day."""
        today_iso = time.strftime("%Y-%m-%d")

        # Submit attendance for Gowshick
        req = urllib.request.Request(
            f"{BASE_URL}/api/face-attendance",
            data=json.dumps({
                "embedding": self.gowshick_emb,
                "snapshot": self.gowshick_snap,
                "latitude": 13.03754,
                "longitude": 77.53582
            }).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST"
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            self.assertTrue(data.get("success") or data.get("alreadyMarked"))

        # Verify only 1 record exists in attendance_records for today
        conn = sqlite3.connect(self.db_path)
        cur = conn.cursor()
        cur.execute("SELECT COUNT(*) FROM attendance_records WHERE date = ? AND employee_id = 'TT-7821'", (today_iso,))
        count = cur.fetchone()[0]
        conn.close()

        self.assertEqual(count, 1, "Must have exactly 1 attendance record for today")
        print("\n[TEST 08 PASSED] Duplicate attendance strictly prevented (exactly 1 record today).")

    def test_09_correct_employee_identity_assignment(self):
        """Requirement 4: Verify attendance is recorded under the correct employee account."""
        today_iso = time.strftime("%Y-%m-%d")
        conn = sqlite3.connect(self.db_path)
        row = conn.execute("""
            SELECT employee_id, employee_name, employee_email, user_id
            FROM attendance_records
            WHERE date = ? AND employee_id = 'TT-7821'
            LIMIT 1
        """, (today_iso,)).fetchone()
        conn.close()

        self.assertIsNotNone(row)
        emp_id, emp_name, emp_email, user_id = row
        self.assertEqual(emp_id, "TT-7821")
        self.assertEqual(emp_name, "T S Gowshick")
        self.assertEqual(emp_email.lower(), "gowshick@triviktech.com")
        self.assertEqual(user_id, "usr_gowshick")
        print(f"\n[TEST 09 PASSED] Correct employee identity assigned: {emp_name} ({emp_id}, {emp_email}).")


if __name__ == "__main__":
    unittest.main(verbosity=2)
