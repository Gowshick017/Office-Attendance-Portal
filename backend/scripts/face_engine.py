"""
TRIVIK TECHNOLOGIES - ATTENDFLOW AI
Unified Biometric Facial Feature Extraction & Matching Engine
Powered by Pretrained Deep Learning ArcFace (InsightFace buffalo_s)
Provides standardized 512-D facial feature embeddings, SCRFD face detection,
canonical 5-point facial landmark alignment, and exact biometric identification.
Single Authoritative Database: backend/database/attendflow.db
"""

import os
import sys
import json
import math
import base64
import sqlite3
import argparse
import numpy as np
import cv2

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
WORKSPACE_ROOT = os.path.abspath(os.path.join(BACKEND_DIR, ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from database.connection import get_db_connection as get_authoritative_db_connection

# Load environment variables from backend/.env if available
try:
    from dotenv import load_dotenv
    _env_path = os.path.join(BACKEND_DIR, ".env")
    if os.path.exists(_env_path):
        load_dotenv(_env_path)
except Exception:
    pass

models_env = os.getenv("MODELS_DIR")
if models_env:
    MODELS_DIR = models_env if os.path.isabs(models_env) else os.path.join(BACKEND_DIR, models_env)
else:
    MODELS_DIR = os.path.join(BACKEND_DIR, "models")

# Single authoritative database path
db_env = os.getenv("DB_PATH") or os.getenv("DATABASE_PATH")
if db_env:
    DB_PATH = db_env if os.path.isabs(db_env) else os.path.join(BACKEND_DIR, db_env)
else:
    DB_PATH = os.path.join(BACKEND_DIR, "database", "attendflow.db")
DB_PATHS = [DB_PATH]

# Standard ArcFace cosine similarity threshold: >= 0.45 is verified match
try:
    CONFIDENCE_THRESHOLD = float(os.getenv("CONFIDENCE_THRESHOLD", "0.45"))
except (ValueError, TypeError):
    CONFIDENCE_THRESHOLD = 0.45

try:
    EMBEDDING_DIMENSION = int(os.getenv("EMBEDDING_DIMENSION", "512"))
except (ValueError, TypeError):
    EMBEDDING_DIMENSION = 512

MODEL_NAME = "InsightFace ArcFace buffalo_s (MobileFaceNet w600k_mbf)"

# Global singleton for InsightFace FaceAnalysis
_face_app = None


def get_face_app():
    """
    Initializes and returns the singleton InsightFace FaceAnalysis application.
    Uses CPU Execution Provider with buffalo_s model pack (SCRFD + ArcFace).
    """
    global _face_app
    if _face_app is None:
        try:
            from insightface.app import FaceAnalysis
            model_name = os.getenv("FACE_MODEL_NAME", "buffalo_s")
            provider = os.getenv("EXECUTION_PROVIDER", "CPUExecutionProvider")
            app = FaceAnalysis(
                name=model_name,
                root=MODELS_DIR,
                providers=[provider]
            )
            app.prepare(ctx_id=0, det_size=(640, 640))
            _face_app = app
        except Exception as e:
            sys.stderr.write(f"[FACE_ENGINE ERROR] Failed to initialize InsightFace: {e}\n")
            raise e
    return _face_app


def get_db_connection():
    """Returns a connection to the authoritative database (MySQL attendance_flow with resilient fallback)."""
    return get_authoritative_db_connection()


def decode_base64_image(b64_string):
    """Decodes a base64 string or data URI into an OpenCV BGR image."""
    try:
        if not b64_string:
            return None
        if "," in b64_string:
            b64_string = b64_string.split(",", 1)[1]
        img_bytes = base64.b64decode(b64_string)
        nparr = np.frombuffer(img_bytes, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        return img
    except Exception as e:
        sys.stderr.write(f"[FACE_ENGINE WARN] Failed to decode base64 image: {e}\n")
        return None


def encode_image_base64(image_bgr):
    """Encodes an OpenCV image to a base64 JPEG data URI."""
    if image_bgr is None or image_bgr.size == 0:
        return None
    _, buffer = cv2.imencode(".jpg", image_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 92])
    b64_str = base64.b64encode(buffer).decode("utf-8")
    return f"data:image/jpeg;base64,{b64_str}"


def extract_face_biometrics(image_bgr_or_base64):
    """
    Centralized biometric extraction pipeline:
    1. Decodes image (if base64).
    2. Runs SCRFD face detector and 5-point facial landmark alignment.
    3. Selects primary face (highest detection score or largest face).
    4. Extracts genuine 512-D ArcFace feature vector.
    5. Normalizes embedding using L2 norm.
    6. Returns structured dict or None if no face detected.
    Strictly NO synthetic fallback!
    """
    if isinstance(image_bgr_or_base64, str):
        img = decode_base64_image(image_bgr_or_base64)
    else:
        img = image_bgr_or_base64

    if img is None or img.size == 0:
        return {
            "success": False,
            "faceDetected": False,
            "error": "Empty or invalid image data provided."
        }

    app = get_face_app()
    faces = app.get(img)

    if not faces or len(faces) == 0:
        # If the image is tightly cropped, embed it in a padded canvas to assist detector
        h, w = img.shape[:2]
        if h < 360 or w < 360:
            pad_h = max(80, (360 - h) // 2)
            pad_w = max(80, (360 - w) // 2)
            padded = cv2.copyMakeBorder(img, pad_h, pad_h, pad_w, pad_w, cv2.BORDER_REFLECT)
            faces = app.get(padded)

    if not faces or len(faces) == 0:
        return {
            "success": False,
            "faceDetected": False,
            "error": "No human face detected in the image. Please position your face clearly in front of the camera."
        }

    # Select primary face: highest detection score
    primary_face = max(faces, key=lambda f: float(f.det_score))

    # Extract 512-D ArcFace embedding and L2 normalize
    raw_emb = primary_face.embedding
    norm = float(np.linalg.norm(raw_emb))
    if norm < 1e-6:
        return {
            "success": False,
            "faceDetected": True,
            "error": "Degenerate facial feature vector extracted."
        }

    norm_emb = [round(float(v / norm), 6) for v in raw_emb]

    # Bounding box [x1, y1, x2, y2]
    bbox = [int(v) for v in primary_face.bbox]
    h, w = img.shape[:2]
    x1, y1, x2, y2 = max(0, bbox[0]), max(0, bbox[1]), min(w, bbox[2]), min(h, bbox[3])
    face_crop = img[y1:y2, x1:x2] if (x2 > x1 and y2 > y1) else img
    crop_b64 = encode_image_base64(face_crop)

    return {
        "success": True,
        "faceDetected": True,
        "embedding": norm_emb,
        "embeddingDimension": len(norm_emb),
        "bbox": bbox,
        "detScore": round(float(primary_face.det_score), 4),
        "faceCrop": crop_b64,
        "model": MODEL_NAME
    }


def extract_face_embedding(image_bgr_or_base64):
    """
    Convenience wrapper returning 512-D normalized embedding list, or None.
    """
    res = extract_face_biometrics(image_bgr_or_base64)
    if res.get("success") and res.get("embedding"):
        return res["embedding"]
    return None


def extract_512d_embedding(image_bgr_or_base64):
    """Alias for extract_face_embedding."""
    return extract_face_embedding(image_bgr_or_base64)


def extract_128d_embedding(image_bgr_or_base64):
    """
    Backward-compatibility alias. Upgraded to extract 512-D ArcFace embedding.
    """
    return extract_face_embedding(image_bgr_or_base64)


def calculate_cosine_similarity(vec_a, vec_b):
    """
    Calculates cosine similarity between two normalized feature vectors.
    Since vectors are unit L2 normalized, dot product equals cosine similarity.
    """
    if not vec_a or not vec_b or len(vec_a) != len(vec_b):
        return 0.0
    dot = sum(a * b for a, b in zip(vec_a, vec_b))
    norm_a = math.sqrt(sum(a * a for a in vec_a))
    norm_b = math.sqrt(sum(b * b for b in vec_b))
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return float(dot / (norm_a * norm_b))


def get_all_enrolled_profiles():
    """
    Fetches all registered active employees and their primary face biometric embeddings
    strictly from the centralized authoritative SQLite database (backend/database/attendflow.db).
    """
    conn = get_db_connection()
    profiles = []
    try:
        rows = conn.execute("""
            SELECT u.id, u.employee_id, u.name, u.email, u.department_name, u.position_title,
                   u.role, u.avatar, fb.embedding, fb.embedding_dimension, fb.face_snapshot
            FROM users u
            LEFT JOIN face_biometrics fb ON u.id = fb.user_id AND fb.is_primary = 1
            WHERE u.is_active = 1
            ORDER BY u.created_at ASC
        """).fetchall()

        for r in rows:
            p = {
                "id": r["id"],
                "employeeId": r["employee_id"],
                "name": r["name"],
                "email": r["email"],
                "department": r["department_name"],
                "position": r["position_title"],
                "role": r["role"],
                "avatar": r["avatar"] or r["face_snapshot"],
                "faceSnapshot": r["face_snapshot"],
                "faceEmbedding": None,
                "embeddingDimension": r["embedding_dimension"]
            }
            if r["embedding"]:
                try:
                    emb = json.loads(r["embedding"])
                    if isinstance(emb, list) and len(emb) == EMBEDDING_DIMENSION:
                        p["faceEmbedding"] = emb
                except Exception:
                    pass
            profiles.append(p)
    finally:
        conn.close()

    return profiles


def find_matching_employee(query_embedding, threshold=CONFIDENCE_THRESHOLD, target_employee_id=None):
    """
    Identifies the EXACT employee matching query_embedding.
    If target_employee_id is specified, verifies ONLY against that employee's enrolled face.
    Otherwise, performs 1:N biometric search across all enrolled employees.

    CRITICAL SAFETY RULES:
    1. If query_embedding is invalid or dimensions mismatch, returns (None, 0.0).
    2. If highest similarity is < threshold (0.70), returns (None, highest_sim).
    3. NEVER fall back to default users or arbitrary employees!
    """
    if not query_embedding or len(query_embedding) != EMBEDDING_DIMENSION:
        return None, 0.0

    profiles = get_all_enrolled_profiles()
    if not profiles:
        return None, 0.0

    # 1. Target-Specific 1:1 Verification
    if target_employee_id:
        target_norm = str(target_employee_id).strip().lower()
        target_user = next(
            (p for p in profiles if (
                p.get("employeeId", "").lower() == target_norm or
                p.get("id", "").lower() == target_norm or
                p.get("email", "").lower() == target_norm
            )),
            None
        )
        if target_user and target_user.get("faceEmbedding"):
            sim = calculate_cosine_similarity(query_embedding, target_user["faceEmbedding"])
            if sim >= threshold:
                return target_user, sim
            else:
                return None, sim
        return None, 0.0

    # 2. 1:N Global Biometric Search
    best_match = None
    best_sim = -1.0

    for user in profiles:
        emb = user.get("faceEmbedding")
        if emb and len(emb) == EMBEDDING_DIMENSION:
            sim = calculate_cosine_similarity(query_embedding, emb)
            if sim > best_sim:
                best_sim = sim
                best_match = user

    # Strict threshold enforcement: reject if below confidence threshold
    if best_match and best_sim >= threshold:
        return best_match, best_sim

    return None, max(0.0, best_sim)


def enroll_employee_face(employee_id_or_email, embedding, snapshot_b64=None):
    """
    Enrolls or updates an employee's face biometrics in the centralized attendflow.db
    under an ACID transaction.
    """
    if not embedding or len(embedding) != EMBEDDING_DIMENSION:
        raise ValueError(f"Invalid embedding: Expected {EMBEDDING_DIMENSION}-D vector.")

    target = employee_id_or_email.strip().lower()
    import time
    now_str = time.strftime("%Y-%m-%d %H:%M:%S")

    conn = get_db_connection()
    try:
        with conn:
            u = conn.execute(
                "SELECT id, employee_id, email FROM users WHERE LOWER(employee_id) = ? OR LOWER(email) = ? OR id = ? LIMIT 1",
                (target, target, target)
            ).fetchone()

            if not u:
                return False

            uid, empid, uemail = u["id"], u["employee_id"], u["email"]
            bio_id = f"bio_{uid}"

            conn.execute("""
                INSERT INTO face_biometrics (
                    id, user_id, employee_id, embedding, embedding_dimension,
                    face_snapshot, confidence_baseline, is_primary, enrolled_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, 0.95, 1, ?, ?)
                ON CONFLICT(user_id, is_primary) DO UPDATE SET
                    embedding = excluded.embedding,
                    embedding_dimension = excluded.embedding_dimension,
                    face_snapshot = excluded.face_snapshot,
                    updated_at = excluded.updated_at
            """, (bio_id, uid, empid, json.dumps(embedding), EMBEDDING_DIMENSION, snapshot_b64, now_str, now_str))

            if snapshot_b64:
                conn.execute("UPDATE users SET avatar = ?, updated_at = ? WHERE id = ?", (snapshot_b64, now_str, uid))

        return True
    finally:
        conn.close()


def reembed_all_profiles():
    """
    Migrates all existing face snapshots in attendflow.db to genuine 512-D ArcFace embeddings.
    """
    conn = get_db_connection()
    try:
        rows = conn.execute("""
            SELECT fb.id, fb.user_id, fb.employee_id, fb.face_snapshot, u.name, u.email
            FROM face_biometrics fb
            JOIN users u ON fb.user_id = u.id
            WHERE fb.face_snapshot IS NOT NULL AND length(fb.face_snapshot) > 100
        """).fetchall()

        updated_count = 0
        failed_count = 0

        for r in rows:
            b64 = r["face_snapshot"]
            res = extract_face_biometrics(b64)
            if res.get("success") and res.get("embedding"):
                emb = res["embedding"]
                conn.execute("""
                    UPDATE face_biometrics
                    SET embedding = ?, embedding_dimension = ?, updated_at = datetime('now', 'localtime')
                    WHERE id = ?
                """, (json.dumps(emb), EMBEDDING_DIMENSION, r["id"]))
                updated_count += 1
                sys.stdout.write(f"[REEMBED SUCCESS] Re-embedded {r['name']} ({r['email']}) -> 512-D ArcFace\n")
            else:
                failed_count += 1
                sys.stderr.write(f"[REEMBED WARN] Could not extract face for {r['name']} ({r['email']}): {res.get('error')}\n")

        conn.commit()
        return {"updated": updated_count, "failed": failed_count, "total": len(rows)}
    finally:
        conn.close()


def main():
    parser = argparse.ArgumentParser(description="AttendFlow Deep Learning Biometric Face Engine")
    subparsers = parser.add_subparsers(dest="command")

    # Command: extract
    p_ext = subparsers.add_parser("extract")
    p_ext.add_argument("--base64", help="Base64 encoded image string")
    p_ext.add_argument("--file", help="Path to image file")

    # Command: match
    p_match = subparsers.add_parser("match")
    p_match.add_argument("--base64", help="Base64 image to match against database")
    p_match.add_argument("--file", help="Path to image file to match")
    p_match.add_argument("--target", help="Target employee ID or email (optional)")
    p_match.add_argument("--threshold", type=float, default=CONFIDENCE_THRESHOLD)

    # Command: enroll
    p_enroll = subparsers.add_parser("enroll")
    p_enroll.add_argument("--email", required=True, help="Employee email or ID")
    p_enroll.add_argument("--base64", help="Base64 image to enroll")
    p_enroll.add_argument("--file", help="Path to image file to enroll")

    # Command: reembed-all
    subparsers.add_parser("reembed-all")

    args = parser.parse_args()

    if args.command == "extract":
        img = None
        if args.base64:
            img = decode_base64_image(args.base64)
        elif args.file and os.path.exists(args.file):
            img = cv2.imread(args.file)

        if img is None:
            print(json.dumps({"success": False, "error": "Invalid or missing image input"}))
            sys.exit(1)

        result = extract_face_biometrics(img)
        print(json.dumps(result))
        if not result.get("success"):
            sys.exit(1)

    elif args.command == "match":
        img = None
        if args.base64:
            img = decode_base64_image(args.base64)
        elif args.file and os.path.exists(args.file):
            img = cv2.imread(args.file)

        if img is None:
            print(json.dumps({"success": False, "error": "Invalid or missing image input"}))
            sys.exit(1)

        bio_res = extract_face_biometrics(img)
        if not bio_res.get("success"):
            print(json.dumps({
                "success": False,
                "recognized": False,
                "error": bio_res.get("error", "No face detected in live image.")
            }))
            sys.exit(1)

        embedding = bio_res["embedding"]
        matched_user, sim = find_matching_employee(embedding, args.threshold, args.target)

        if matched_user:
            print(json.dumps({
                "success": True,
                "recognized": True,
                "similarity": round(float(sim), 4),
                "confidencePct": round(float(sim * 100), 1),
                "employee": {
                    "id": matched_user["id"],
                    "name": matched_user["name"],
                    "email": matched_user["email"],
                    "employeeId": matched_user["employeeId"],
                    "department": matched_user["department"],
                    "position": matched_user["position"],
                    "role": matched_user["role"],
                    "avatar": matched_user.get("avatar")
                }
            }))
        else:
            print(json.dumps({
                "success": True,
                "recognized": False,
                "similarity": round(float(sim), 4),
                "confidencePct": round(float(sim * 100), 1),
                "message": f"No registered employee face matched above threshold ({args.threshold * 100:.1f}%)."
            }))

    elif args.command == "enroll":
        img = None
        if args.base64:
            img = decode_base64_image(args.base64)
        elif args.file and os.path.exists(args.file):
            img = cv2.imread(args.file)

        if img is None:
            print(json.dumps({"success": False, "error": "Invalid or missing image input"}))
            sys.exit(1)

        bio_res = extract_face_biometrics(img)
        if not bio_res.get("success"):
            print(json.dumps({
                "success": False,
                "error": bio_res.get("error", "No face detected for enrollment.")
            }))
            sys.exit(1)

        embedding = bio_res["embedding"]
        crop_b64 = bio_res["faceCrop"]
        ok = enroll_employee_face(args.email, embedding, crop_b64)
        print(json.dumps({
            "success": ok,
            "embeddingDimension": len(embedding),
            "faceCrop": crop_b64
        }))

    elif args.command == "reembed-all":
        stats = reembed_all_profiles()
        print(json.dumps({"success": True, "stats": stats}))

    else:
        parser.print_help()


if __name__ == "__main__":
    main()
