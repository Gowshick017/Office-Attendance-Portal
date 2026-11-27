/**
 * TRIVIK TECHNOLOGIES - ATTENDFLOW AI
 * MySQL Connection Pool & Query Engine (MySQL 8.0 / MySQL Workbench)
 * Target Schema: attendance_flow
 */

import mysql from "mysql2/promise";

let _mysqlPool: mysql.Pool | null = null;
let _connectionTested = false;
let _isAvailable = false;

export function getMySqlConfig() {
  return {
    host: process.env.DB_HOST || "localhost",
    port: process.env.DB_PORT ? parseInt(process.env.DB_PORT, 10) : 3306,
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "attendance_flow",
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    connectTimeout: 5000,
  };
}

export function getMySqlPool(): mysql.Pool | null {
  if (process.env.DB_TYPE === "sqlite") {
    return null;
  }

  if (!_mysqlPool) {
    const config = getMySqlConfig();
    try {
      _mysqlPool = mysql.createPool(config);
    } catch (err) {
      console.warn("[MySQL] Failed to initialize connection pool:", err);
      _mysqlPool = null;
    }
  }
  return _mysqlPool;
}

export async function checkMySqlConnection(): Promise<{ ok: boolean; message: string }> {
  const pool = getMySqlPool();
  if (!pool) {
    return { ok: false, message: "MySQL pool not initialized (DB_TYPE may be set to sqlite)." };
  }

  try {
    const conn = await pool.getConnection();
    await conn.ping();
    conn.release();
    _isAvailable = true;
    _connectionTested = true;
    return { ok: true, message: "Connected successfully to MySQL schema 'attendance_flow'." };
  } catch (err: any) {
    _isAvailable = false;
    _connectionTested = true;
    const msg = err.message || String(err);
    if (err.code === "ER_ACCESS_DENIED_ERROR") {
      return { ok: false, message: "Access denied: Please verify DB_PASSWORD in .env." };
    }
    if (err.code === "ER_BAD_DB_ERROR") {
      return { ok: false, message: "Schema 'attendance_flow' does not exist yet. Please run migration or workbench script." };
    }
    return { ok: false, message: `MySQL connection failed: ${msg}` };
  }
}

/**
 * Execute a query on MySQL attendance_flow schema safely
 */
export async function queryMySQL<T = any>(sql: string, params: any[] = []): Promise<T[]> {
  const pool = getMySqlPool();
  if (!pool) return [];

  try {
    const [rows] = await pool.execute(sql, params);
    return rows as T[];
  } catch (err: any) {
    if (!_connectionTested) {
      console.warn("[MySQL NOTICE] Query pending valid credentials or schema initialization:", err.message);
      _connectionTested = true;
    }
    return [];
  }
}

/**
 * Synchronize attendance record to MySQL attendance_records table
 */
export async function syncAttendanceToMySQL(r: any): Promise<boolean> {
  const pool = getMySqlPool();
  if (!pool) return false;

  const rawUserId = r.userId || r.user_id || `usr_${r.employeeId}`;
  let resolvedUserId = rawUserId;

  try {
    // 1. Ensure user exists in MySQL users table to satisfy foreign key integrity
    const [uRows]: any = await pool.execute(
      "SELECT id FROM users WHERE id = ? OR employee_id = ? OR LOWER(email) = ? LIMIT 1",
      [rawUserId, r.employeeId, (r.employeeEmail || "").toLowerCase()]
    );

    if (uRows && uRows.length > 0) {
      resolvedUserId = uRows[0].id;
    } else {
      await pool.execute(`
        INSERT INTO users (
          id, employee_id, name, email, password_hash,
          department_name, position_title, role, is_active, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'AUTO_PROVISIONED', 'General', 'Employee', 'EMPLOYEE', 1, NOW(), NOW())
        ON DUPLICATE KEY UPDATE updated_at = NOW()
      `, [rawUserId, r.employeeId, r.employeeName, (r.employeeEmail || "").toLowerCase()]);
    }
  } catch (err: any) {
    console.warn("[MySQL] User check note:", err.message);
  }

  const sql = `
    INSERT INTO attendance_records (
      id, user_id, employee_id, employee_name, employee_email,
      date, display_date, short_date, check_in_time, check_out_time,
      check_in_timestamp, check_out_timestamp, gross_hours, net_hours,
      status, work_location, latitude, longitude, location_accuracy,
      distance_from_office_meters, geofence_status, office_address,
      office_latitude, office_longitude, geofence_radius_meters,
      marked_by, verification_token, audit_remarks,
      confidence_score, anti_spoofing_passed, source, created_at, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?,
      ?, ?, ?,
      ?, ?, ?,
      ?, 1, ?, NOW(), NOW()
    )
    ON DUPLICATE KEY UPDATE
      check_out_time = VALUES(check_out_time),
      check_out_timestamp = VALUES(check_out_timestamp),
      gross_hours = VALUES(gross_hours),
      net_hours = VALUES(net_hours),
      status = VALUES(status),
      work_location = VALUES(work_location),
      latitude = VALUES(latitude),
      longitude = VALUES(longitude),
      distance_from_office_meters = VALUES(distance_from_office_meters),
      geofence_status = VALUES(geofence_status),
      audit_remarks = VALUES(audit_remarks),
      updated_at = NOW();
  `;

  try {
    await pool.execute(sql, [
      r.id, resolvedUserId, r.employeeId, r.employeeName, r.employeeEmail,
      r.date, r.displayDate || r.date, r.shortDate || r.date, r.checkInTime, r.checkOutTime || null,
      r.checkInTimestamp, r.checkOutTimestamp || null, r.grossHours || "0h 0m", r.netHours || "0h 0m",
      r.status, r.workLocation || "LOCATION_UNAVAILABLE", r.latitude || null, r.longitude || null, r.locationAccuracy || null,
      r.distanceFromOfficeMeters || null, r.geofenceStatus || "UNAVAILABLE", r.officeAddress || null,
      r.officeLatitude || 13.03754, r.officeLongitude || 77.53582, r.geofenceRadiusMeters || 200.0,
      r.markedBy || "AttendFlow Portal", r.token || r.verificationToken || `TOK-${r.id}`, r.auditRemarks || "",
      r.confidenceScore || 95.0, r.source || "web_portal"
    ]);

    // Handle separate WFO / WFH tables
    if (r.workLocation === "WFO") {
      await pool.execute(`
        REPLACE INTO wfo_attendance_records (
          id, attendance_id, user_id, employee_id, employee_name, employee_email,
          date, check_in_time, latitude, longitude, location_accuracy,
          distance_from_office_meters, office_address, office_latitude,
          office_longitude, geofence_radius_meters, verification_token, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
      `, [
        `wfo_${r.id}`, r.id, resolvedUserId, r.employeeId, r.employeeName, r.employeeEmail,
        r.date, r.checkInTime, r.latitude || 13.03754, r.longitude || 77.53582, r.locationAccuracy || null,
        r.distanceFromOfficeMeters || 0.0, r.officeAddress || "", r.officeLatitude || 13.03754,
        r.officeLongitude || 77.53582, r.geofenceRadiusMeters || 200.0, r.token || `TOK-${r.id}`
      ]);
    } else if (r.workLocation === "WFH") {
      await pool.execute(`
        REPLACE INTO wfh_attendance_records (
          id, attendance_id, user_id, employee_id, employee_name, employee_email,
          date, check_in_time, latitude, longitude, location_accuracy,
          distance_from_office_meters, office_address, office_latitude,
          office_longitude, geofence_radius_meters, verification_token, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
      `, [
        `wfh_${r.id}`, r.id, resolvedUserId, r.employeeId, r.employeeName, r.employeeEmail,
        r.date, r.checkInTime, r.latitude || null, r.longitude || null, r.locationAccuracy || null,
        r.distanceFromOfficeMeters || null, r.officeAddress || "", r.officeLatitude || 13.03754,
        r.officeLongitude || 77.53582, r.geofenceRadiusMeters || 200.0, r.token || `TOK-${r.id}`
      ]);
    }

    return true;
  } catch (err: any) {
    console.warn("[MySQL] syncAttendanceToMySQL note:", err.message);
    return false;
  }
}

/**
 * Synchronize user profile to MySQL users table & company_attendance.employees
 */
export async function syncUserToMySQL(user: any): Promise<boolean> {
  const pool = getMySqlPool();
  if (!pool) return false;

  try {
    const id = user.id;
    const empId = user.employeeId || `TT-${Math.floor(1000 + Math.random() * 9000)}`;
    const name = user.name;
    const email = (user.email || "").toLowerCase();
    const pwdHash = user.passwordHash || user.password || "Password@123";
    const dept = user.department || "Software Engineering";
    const pos = user.position || "Software Engineer";
    const role = user.role || "EMPLOYEE";
    const avatar = user.avatar || null;
    const isActive = user.is_active !== false ? 1 : 0;

    await pool.execute(`
      INSERT INTO users (
        id, employee_id, name, email, password_hash,
        department_name, position_title, role, avatar, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
      ON DUPLICATE KEY UPDATE
        name = VALUES(name),
        department_name = VALUES(department_name),
        position_title = VALUES(position_title),
        role = VALUES(role),
        avatar = VALUES(avatar),
        is_active = VALUES(is_active),
        updated_at = NOW();
    `, [id, empId, name, email, pwdHash, dept, pos, role, avatar, isActive]);

    // Also sync to company_attendance.employees for MySQL Workbench compatibility
    try {
      await pool.execute(`
        INSERT INTO company_attendance.employees (username, email_id, position)
        VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE
          username = VALUES(username),
          position = VALUES(position);
      `, [name, email, pos]);
    } catch {}

    return true;
  } catch (err: any) {
    console.warn("[MySQL] syncUserToMySQL note:", err.message);
    return false;
  }
}

/**
 * Synchronize face biometric vector to MySQL face_biometrics table
 */
export async function syncFaceBiometricToMySQL(bio: {
  userId: string;
  employeeId: string;
  embedding: number[];
  faceSnapshot?: string;
  confidenceBaseline?: number;
}): Promise<boolean> {
  const pool = getMySqlPool();
  if (!pool) return false;

  try {
    const embeddingStr = JSON.stringify(bio.embedding);
    const dim = Array.isArray(bio.embedding) ? bio.embedding.length : 512;
    const bioId = `bio_${bio.userId}`;

    // Clean any prior biometric records for this employee
    try {
      await pool.execute(
        "DELETE FROM face_biometrics WHERE employee_id = ? OR user_id = ?",
        [bio.employeeId, bio.userId]
      );
    } catch {}

    await pool.execute(`
      INSERT INTO face_biometrics (
        id, user_id, employee_id, embedding, embedding_dimension,
        face_snapshot, confidence_baseline, is_primary, enrolled_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, NOW(), NOW())
      ON DUPLICATE KEY UPDATE
        embedding = VALUES(embedding),
        embedding_dimension = VALUES(embedding_dimension),
        face_snapshot = VALUES(face_snapshot),
        confidence_baseline = VALUES(confidence_baseline),
        updated_at = NOW();
    `, [
      bioId,
      bio.userId,
      bio.employeeId,
      embeddingStr,
      dim,
      bio.faceSnapshot || null,
      bio.confidenceBaseline || 0.95
    ]);

    if (bio.faceSnapshot) {
      await pool.execute("UPDATE users SET avatar = ?, updated_at = NOW() WHERE id = ?", [bio.faceSnapshot, bio.userId]);
    }

    return true;
  } catch (err: any) {
    console.warn("[MySQL] syncFaceBiometricToMySQL note:", err.message);
    return false;
  }
}
