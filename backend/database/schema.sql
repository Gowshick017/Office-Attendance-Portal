-- =========================================================================
-- TRIVIK TECHNOLOGIES - ATTENDFLOW AI
-- Relational Database Schema (SQLite 3.x with Strict Constraints & Foreign Keys)
-- =========================================================================

PRAGMA foreign_keys = ON;

-- -------------------------------------------------------------------------
-- 1. DEPARTMENTS TABLE
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS departments (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    code TEXT NOT NULL UNIQUE,
    description TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

-- -------------------------------------------------------------------------
-- 2. POSITIONS (DESIGNATIONS) TABLE
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS positions (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
    level INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

-- -------------------------------------------------------------------------
-- 3. USERS (EMPLOYEES & ADMINISTRATORS) TABLE
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    employee_id TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
    position_id TEXT REFERENCES positions(id) ON DELETE SET NULL,
    department_name TEXT NOT NULL,
    position_title TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'EMPLOYEE' CHECK (role IN ('EMPLOYEE', 'ADMIN', 'MANAGER')),
    avatar TEXT,
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_employee_id ON users(employee_id);
CREATE INDEX IF NOT EXISTS idx_users_department ON users(department_name);

-- -------------------------------------------------------------------------
-- 4. FACE BIOMETRICS TABLE (128-D Biometric Facial Landmark Embeddings)
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS face_biometrics (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    employee_id TEXT NOT NULL,
    embedding TEXT NOT NULL, -- JSON array of 128 normalized float features
    embedding_dimension INTEGER NOT NULL DEFAULT 128,
    face_snapshot TEXT,      -- Base64 thumbnail or image URI
    confidence_baseline REAL NOT NULL DEFAULT 0.95,
    is_primary INTEGER NOT NULL DEFAULT 1 CHECK (is_primary IN (0, 1)),
    enrolled_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    UNIQUE(user_id, is_primary)
);

CREATE INDEX IF NOT EXISTS idx_face_biometrics_user ON face_biometrics(user_id);
CREATE INDEX IF NOT EXISTS idx_face_biometrics_emp_id ON face_biometrics(employee_id);

-- -------------------------------------------------------------------------
-- 5. AUTHORIZED OFFICE LOCATIONS & GEOFENCE CONFIGURATION TABLE
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS office_locations (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    address TEXT NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    radius_meters REAL NOT NULL DEFAULT 200.0,
    is_authorized INTEGER NOT NULL DEFAULT 1 CHECK (is_authorized IN (0, 1)),
    is_primary INTEGER NOT NULL DEFAULT 1 CHECK (is_primary IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

-- -------------------------------------------------------------------------
-- 6. ATTENDANCE RECORDS TABLE (Daily Clock-Ins & Biometric Verifications)
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS attendance_records (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    employee_id TEXT NOT NULL,
    employee_name TEXT NOT NULL,
    employee_email TEXT NOT NULL,
    date TEXT NOT NULL,             -- ISO 'YYYY-MM-DD'
    display_date TEXT NOT NULL,     -- 'Nov 11, 2026'
    short_date TEXT NOT NULL,       -- 'Nov 11'
    check_in_time TEXT NOT NULL,    -- '10:05:47 AM'
    check_out_time TEXT,            -- Nullable until check-out
    check_in_timestamp INTEGER NOT NULL,  -- Epoch milliseconds
    check_out_timestamp INTEGER,          -- Epoch milliseconds
    gross_hours TEXT NOT NULL DEFAULT '0h 0m',
    net_hours TEXT NOT NULL DEFAULT '0h 0m',
    status TEXT NOT NULL DEFAULT 'On-Time' CHECK (status IN ('On-Time', 'Late Arrival', 'Half-Day', 'Absent')),
    work_location TEXT NOT NULL DEFAULT 'LOCATION_UNAVAILABLE' CHECK (work_location IN ('WFO', 'WFH', 'LOCATION_UNAVAILABLE')),
    latitude REAL,
    longitude REAL,
    location_accuracy REAL,
    distance_from_office_meters REAL,
    geofence_status TEXT NOT NULL DEFAULT 'UNAVAILABLE' CHECK (geofence_status IN ('INSIDE', 'OUTSIDE', 'UNAVAILABLE')),
    office_address TEXT DEFAULT '602, Block C, 6th Floor, Brigade Rubix, HMT Main Road, Bengaluru – 560 013, India',
    office_latitude REAL DEFAULT 13.03754,
    office_longitude REAL DEFAULT 77.53582,
    geofence_radius_meters REAL DEFAULT 200.0,
    marked_by TEXT NOT NULL DEFAULT 'Autonomous Laptop Startup Face Recognition Engine',
    verification_token TEXT NOT NULL UNIQUE,
    audit_remarks TEXT,
    confidence_score REAL DEFAULT 95.0,
    anti_spoofing_passed INTEGER NOT NULL DEFAULT 1 CHECK (anti_spoofing_passed IN (0, 1)),
    source TEXT NOT NULL DEFAULT 'laptop_startup' CHECK (source IN ('laptop_startup', 'web_portal', 'manual', 'mobile')),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    UNIQUE(user_id, date)           -- Guaranteed database-level daily deduplication
);

CREATE INDEX IF NOT EXISTS idx_attendance_user_date ON attendance_records(user_id, date);
CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance_records(date);
CREATE INDEX IF NOT EXISTS idx_attendance_emp_email ON attendance_records(employee_email);
CREATE UNIQUE INDEX IF NOT EXISTS idx_uniq_attendance_emp_date ON attendance_records(employee_id, date);
CREATE UNIQUE INDEX IF NOT EXISTS idx_uniq_attendance_email_date ON attendance_records(employee_email, date);
CREATE INDEX IF NOT EXISTS idx_attendance_status ON attendance_records(status);
CREATE INDEX IF NOT EXISTS idx_attendance_work_location ON attendance_records(work_location);
CREATE INDEX IF NOT EXISTS idx_attendance_geofence_status ON attendance_records(geofence_status);

-- -------------------------------------------------------------------------
-- 7. SEPARATE WORK FROM OFFICE (WFO) ATTENDANCE RECORDS TABLE
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS wfo_attendance_records (
    id TEXT PRIMARY KEY,
    attendance_id TEXT NOT NULL REFERENCES attendance_records(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    employee_id TEXT NOT NULL,
    employee_name TEXT NOT NULL,
    employee_email TEXT NOT NULL,
    date TEXT NOT NULL,
    check_in_time TEXT NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    location_accuracy REAL,
    distance_from_office_meters REAL NOT NULL,
    office_address TEXT NOT NULL,
    office_latitude REAL NOT NULL,
    office_longitude REAL NOT NULL,
    geofence_radius_meters REAL NOT NULL,
    verification_token TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    UNIQUE(user_id, date)
);

CREATE INDEX IF NOT EXISTS idx_wfo_user_date ON wfo_attendance_records(user_id, date);
CREATE INDEX IF NOT EXISTS idx_wfo_date ON wfo_attendance_records(date);

-- -------------------------------------------------------------------------
-- 8. SEPARATE WORK FROM HOME (WFH) ATTENDANCE RECORDS TABLE
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS wfh_attendance_records (
    id TEXT PRIMARY KEY,
    attendance_id TEXT NOT NULL REFERENCES attendance_records(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    employee_id TEXT NOT NULL,
    employee_name TEXT NOT NULL,
    employee_email TEXT NOT NULL,
    date TEXT NOT NULL,
    check_in_time TEXT NOT NULL,
    latitude REAL,
    longitude REAL,
    location_accuracy REAL,
    distance_from_office_meters REAL,
    office_address TEXT NOT NULL,
    office_latitude REAL NOT NULL,
    office_longitude REAL NOT NULL,
    geofence_radius_meters REAL NOT NULL,
    verification_token TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    UNIQUE(user_id, date)
);

CREATE INDEX IF NOT EXISTS idx_wfh_user_date ON wfh_attendance_records(user_id, date);
CREATE INDEX IF NOT EXISTS idx_wfh_date ON wfh_attendance_records(date);

-- -------------------------------------------------------------------------
-- 6. LEAVE CATEGORIES TABLE
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS leave_categories (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,     -- 'CASUAL', 'SICK', 'PAID', 'UNPAID'
    name TEXT NOT NULL,
    default_days_per_year INTEGER NOT NULL DEFAULT 12,
    requires_approval INTEGER NOT NULL DEFAULT 1 CHECK (requires_approval IN (0, 1))
);

-- -------------------------------------------------------------------------
-- 7. LEAVE BALANCES TABLE
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS leave_balances (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    year INTEGER NOT NULL,
    category_code TEXT NOT NULL REFERENCES leave_categories(code) ON DELETE RESTRICT,
    allocated_days REAL NOT NULL DEFAULT 12.0,
    used_days REAL NOT NULL DEFAULT 0.0,
    pending_days REAL NOT NULL DEFAULT 0.0,
    remaining_days REAL GENERATED ALWAYS AS (allocated_days - used_days) VIRTUAL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    UNIQUE(user_id, year, category_code)
);

CREATE INDEX IF NOT EXISTS idx_leave_balances_user ON leave_balances(user_id, year);

-- -------------------------------------------------------------------------
-- 8. LEAVE REQUESTS TABLE
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS leave_requests (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    employee_id TEXT NOT NULL,
    employee_name TEXT NOT NULL,
    category_code TEXT NOT NULL REFERENCES leave_categories(code),
    leave_type_name TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    total_days REAL NOT NULL DEFAULT 1.0,
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
    reviewer_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    reviewer_name TEXT DEFAULT 'Pending Review',
    review_remarks TEXT,
    applied_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    reviewed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_leave_requests_user ON leave_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_leave_requests_status ON leave_requests(status);

-- -------------------------------------------------------------------------
-- 9. DEVICES (LAPTOP / HARDWARE CLIENT TERMINALS) TABLE
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS devices (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    device_name TEXT NOT NULL,
    hostname TEXT,
    os_platform TEXT DEFAULT 'Windows',
    is_primary INTEGER NOT NULL DEFAULT 1 CHECK (is_primary IN (0, 1)),
    last_biometric_auth_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_devices_user ON devices(user_id);

-- -------------------------------------------------------------------------
-- 10. AUDIT LOGS TABLE
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    event_type TEXT NOT NULL,
    severity TEXT NOT NULL DEFAULT 'INFO' CHECK (severity IN ('INFO', 'WARN', 'ERROR', 'SECURITY')),
    details TEXT NOT NULL,
    ip_address TEXT DEFAULT '127.0.0.1',
    user_agent TEXT DEFAULT 'AttendFlow-Engine',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_event ON audit_logs(event_type);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at);

-- -------------------------------------------------------------------------
-- 11. SYSTEM CONFIGURATION TABLE
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS system_config (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    description TEXT,
    category TEXT DEFAULT 'general',
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

-- -------------------------------------------------------------------------
-- 12. VIEWS FOR ANALYTICS AND FAST REPORTING
-- -------------------------------------------------------------------------
CREATE VIEW IF NOT EXISTS v_employee_directory AS
SELECT 
    u.id,
    u.employee_id,
    u.name,
    u.email,
    u.department_name,
    u.position_title,
    u.role,
    u.is_active,
    u.avatar,
    u.created_at,
    CASE WHEN fb.id IS NOT NULL THEN 1 ELSE 0 END AS has_face_enrolled,
    fb.enrolled_at AS face_enrolled_at,
    fb.confidence_baseline
FROM users u
LEFT JOIN face_biometrics fb ON u.id = fb.user_id AND fb.is_primary = 1;

CREATE VIEW IF NOT EXISTS v_daily_attendance_summary AS
SELECT 
    date,
    COUNT(id) AS total_marked,
    SUM(CASE WHEN status = 'On-Time' THEN 1 ELSE 0 END) AS on_time_count,
    SUM(CASE WHEN status = 'Late Arrival' THEN 1 ELSE 0 END) AS late_arrival_count,
    SUM(CASE WHEN work_location = 'WFO' THEN 1 ELSE 0 END) AS wfo_count,
    SUM(CASE WHEN work_location = 'WFH' THEN 1 ELSE 0 END) AS wfh_count,
    SUM(CASE WHEN work_location = 'LOCATION_UNAVAILABLE' THEN 1 ELSE 0 END) AS location_unavailable_count,
    SUM(CASE WHEN check_out_time IS NOT NULL THEN 1 ELSE 0 END) AS checked_out_count
FROM attendance_records
GROUP BY date;

CREATE VIEW IF NOT EXISTS v_wfo_attendance AS
SELECT 
    ar.*,
    u.department_name,
    u.position_title
FROM attendance_records ar
LEFT JOIN users u ON ar.user_id = u.id
WHERE ar.work_location = 'WFO';

CREATE VIEW IF NOT EXISTS v_wfh_attendance AS
SELECT 
    ar.*,
    u.department_name,
    u.position_title
FROM attendance_records ar
LEFT JOIN users u ON ar.user_id = u.id
WHERE ar.work_location = 'WFH';
