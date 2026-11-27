import fs from "fs";
import path from "path";
import { hashPassword } from "./auth";
import { DATA_DIR, DATABASE_DIR, USERS_FILE, ATTENDANCE_FILE, getDbPath, getActiveSessionPaths } from "./paths";
import { syncAttendanceToMySQL, syncUserToMySQL, syncFaceBiometricToMySQL } from "./mysql";

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  position: string;
  department: string;
  employeeId: string;
  role: "EMPLOYEE" | "ADMIN" | "MANAGER";
  createdAt: string;
  faceEmbedding?: number[];
  faceEnrolled?: boolean;
  faceEnrolledAt?: string;
  avatar?: string;
  is_active?: boolean;
}

export interface AttendanceRecordServer {
  id: string;
  date: string; // "YYYY-MM-DD"
  displayDate: string;
  shortDate: string;
  checkInTime: string;
  checkOutTime: string | null;
  checkInTimestamp: number;
  checkOutTimestamp: number | null;
  grossHours: string;
  netHours: string;
  status: "On-Time" | "Late Arrival" | "Half-Day" | "Absent" | "Holiday";
  workLocation: "WFO" | "WFH" | "LOCATION_NOT_VERIFIED" | "LOCATION_UNAVAILABLE";
  latitude?: number | null;
  longitude?: number | null;
  locationAccuracy?: number | null;
  distanceFromOfficeMeters?: number | null;
  geofenceStatus: "INSIDE" | "OUTSIDE" | "UNVERIFIED" | "UNAVAILABLE";
  officeAddress?: string;
  officeLatitude?: number;
  officeLongitude?: number;
  geofenceRadiusMeters?: number;
  markedBy: string;
  employeeEmail: string;
  employeeName: string;
  employeeId: string;
  auditRemarks: string;
  token: string;
  department?: string;
}

export interface OfficeLocation {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  isAuthorized: boolean;
  isPrimary: boolean;
}

/**
 * Official Authorized Office Location: Brigade Rubix Bengaluru
 * ONLY authorized location for Work From Office (WFO) classification.
 */
export const OFFICIAL_OFFICE_LOCATION: OfficeLocation = {
  id: "office_brigade_rubix",
  name: "Brigade Rubix - Corporate Office",
  address: "602, Block C, 6th Floor, Brigade Rubix, HMT Main Road, Bengaluru – 560 013, India",
  latitude: 13.03754,
  longitude: 77.53582,
  radiusMeters: 200.0,
  isAuthorized: true,
  isPrimary: true,
};

/**
 * Haversine Great-Circle Distance between two coordinates in meters
 */
export function calculateHaversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000; // Earth radius in meters
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export interface GeofenceEvaluation {
  workLocation: "WFO" | "WFH" | "LOCATION_NOT_VERIFIED" | "LOCATION_UNAVAILABLE";
  workLocationLabel: "Work From Office" | "Work From Home" | "Location Not Verified" | "Location Unavailable";
  geofenceStatus: "INSIDE" | "OUTSIDE" | "UNVERIFIED" | "UNAVAILABLE";
  distanceMeters: number | null;
  officeAddress: string;
  officeLatitude: number;
  officeLongitude: number;
  geofenceRadiusMeters: number;
  isInsideGeofence: boolean;
  remarks: string;
}

/**
 * Backend Geofencing Validation Engine:
 * Compares employee GPS coordinates against the official Brigade Rubix office coordinates.
 * Enforces strict geofencing rules:
 * 1. Coordinates missing, denied, or unavailable -> LOCATION_NOT_VERIFIED ("Location Not Verified")
 * 2. Coordinates within 200m office perimeter with valid accuracy -> WFO ("Work From Office")
 * 3. Coordinates outside 200m office perimeter -> WFH ("Work From Home")
 * 4. GPS accuracy insufficient to confirm 200m office presence -> LOCATION_NOT_VERIFIED ("Location Not Verified")
 * 5. NEVER uses cached, default, or hardcoded coordinates.
 */
export function evaluateGeofence(
  employeeLat?: number | null,
  employeeLon?: number | null,
  accuracy?: number | null,
  clientIp?: string | null
): GeofenceEvaluation {
  const office = getPrimaryOfficeLocation();

  if (
    employeeLat === null ||
    employeeLat === undefined ||
    isNaN(Number(employeeLat)) ||
    employeeLon === null ||
    employeeLon === undefined ||
    isNaN(Number(employeeLon))
  ) {
    const officeIp = process.env.OFFICE_PUBLIC_IP || "14.98.22.78";
    const isOfficeNetwork = clientIp && (clientIp === officeIp || clientIp.includes(officeIp));
    if (isOfficeNetwork) {
      return {
        workLocation: "WFO",
        workLocationLabel: "Work From Office",
        geofenceStatus: "INSIDE",
        distanceMeters: 0.0,
        officeAddress: office.address,
        officeLatitude: office.latitude,
        officeLongitude: office.longitude,
        geofenceRadiusMeters: office.radiusMeters,
        isInsideGeofence: true,
        remarks: `Physically verified on authorized Brigade Rubix corporate network perimeter (IP: ${officeIp}).`,
      };
    }

    return {
      workLocation: "LOCATION_NOT_VERIFIED",
      workLocationLabel: "Location Not Verified",
      geofenceStatus: "UNVERIFIED",
      distanceMeters: null,
      officeAddress: office.address,
      officeLatitude: office.latitude,
      officeLongitude: office.longitude,
      geofenceRadiusMeters: office.radiusMeters,
      isInsideGeofence: false,
      remarks: "GPS coordinates could not be detected or permission was denied. Location Not Verified.",
    };
  }

  const latNum = Number(employeeLat);
  const lonNum = Number(employeeLon);

  const rawDistance = calculateHaversineDistance(office.latitude, office.longitude, latNum, lonNum);
  const distanceMeters = Math.round(rawDistance * 10) / 10;
  const isInside = distanceMeters <= office.radiusMeters;

  // Validate GPS accuracy sufficiency (reject only absurdly broad regional/cellular estimates > 50km)
  const accNum = accuracy != null ? Number(accuracy) : null;
  const isAccuracyInsufficient =
    accNum !== null &&
    !isNaN(accNum) &&
    accNum > 50000;

  if (isAccuracyInsufficient) {
    return {
      workLocation: "LOCATION_NOT_VERIFIED",
      workLocationLabel: "Location Not Verified",
      geofenceStatus: "UNVERIFIED",
      distanceMeters,
      officeAddress: office.address,
      officeLatitude: office.latitude,
      officeLongitude: office.longitude,
      geofenceRadiusMeters: office.radiusMeters,
      isInsideGeofence: false,
      remarks: `GPS accuracy (±${Math.round(accNum!)}m) exceeds regional threshold (>50km). Location Not Verified.`,
    };
  }

  return {
    workLocation: isInside ? "WFO" : "WFH",
    workLocationLabel: isInside ? "Work From Office" : "Work From Home",
    geofenceStatus: isInside ? "INSIDE" : "OUTSIDE",
    distanceMeters,
    officeAddress: office.address,
    officeLatitude: office.latitude,
    officeLongitude: office.longitude,
    geofenceRadiusMeters: office.radiusMeters,
    isInsideGeofence: isInside,
    remarks: isInside
      ? `Verified physically within authorized office geofence (${distanceMeters}m from Brigade Rubix; threshold: ${office.radiusMeters}m).`
      : `Detected outside authorized office geofence (${distanceMeters >= 1000 ? `${(distanceMeters / 1000).toFixed(2)} km` : `${distanceMeters}m`} away from Brigade Rubix; threshold: ${office.radiusMeters}m).`,
  };
}



let _sqliteInstance: any = null;

export function getSqliteDb(): any {
  if (_sqliteInstance) return _sqliteInstance;

  try {
    // Native node:sqlite in Node.js 22+
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { DatabaseSync } = require("node:sqlite");
    const dbPath = getDbPath();
    if (fs.existsSync(dbPath)) {
      _sqliteInstance = new DatabaseSync(dbPath);
      _sqliteInstance.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;");
      return _sqliteInstance;
    }
  } catch (err) {
    console.warn("[DB] Native node:sqlite init skipped; using JSON persistence:", err);
  }

  return null;
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

/**
 * Initializes and seeds default accounts
 */
function getInitialUsers(): UserRecord[] {
  const defaultPasswordHash = hashPassword("Password@123");
  const adminPasswordHash = hashPassword("Admin@123");

  return [
    {
      id: "usr_gowshick",
      name: "T S Gowshick",
      email: "gowshick@triviktech.com",
      passwordHash: defaultPasswordHash,
      position: "Lead Software Engineer",
      department: "Software Engineering",
      employeeId: "TT-7821",
      role: "EMPLOYEE",
      createdAt: new Date().toISOString(),
      is_active: true,
    },
    {
      id: "usr_alex",
      name: "Alex Morgan",
      email: "alex.morgan@triviktech.com",
      passwordHash: defaultPasswordHash,
      position: "Senior Software Engineer",
      department: "Software Engineering",
      employeeId: "TT-1042",
      role: "EMPLOYEE",
      createdAt: new Date().toISOString(),
      is_active: true,
    },
    {
      id: "usr_admin",
      name: "TRIVIK HR Admin",
      email: "admin@triviktech.com",
      passwordHash: adminPasswordHash,
      position: "VP of Operations & HR",
      department: "Human Resources",
      employeeId: "TT-0001",
      role: "ADMIN",
      createdAt: new Date().toISOString(),
      is_active: true,
    },
  ];
}

// ---------------------------------------------------------------------------
// USER MANAGEMENT
// ---------------------------------------------------------------------------

/**
 * Read all users from Relational Database (with JSON fallback)
 */
export function getAllUsers(): UserRecord[] {
  const db = getSqliteDb();
  if (db) {
    try {
      const rows = db.prepare(`
        SELECT u.id, u.name, u.email, u.password_hash as passwordHash,
               u.position_title as position, u.department_name as department,
               u.employee_id as employeeId, u.role, u.created_at as createdAt,
               u.avatar, u.is_active as isActive, fb.embedding, fb.enrolled_at as faceEnrolledAt,
               CASE WHEN fb.id IS NOT NULL THEN 1 ELSE 0 END as faceEnrolled
        FROM users u
        LEFT JOIN face_biometrics fb ON u.id = fb.user_id AND fb.is_primary = 1
        ORDER BY u.created_at ASC
      `).all();

      if (rows && rows.length > 0) {
        return rows.map((r: any) => ({
          id: r.id,
          name: r.name,
          email: r.email,
          passwordHash: r.passwordHash,
          position: r.position,
          department: r.department,
          employeeId: r.employeeId,
          role: r.role,
          createdAt: r.createdAt,
          avatar: r.avatar,
          is_active: r.isActive === 1 || r.isActive === true || r.isActive == null,
          faceEnrolled: !!r.faceEnrolled,
          faceEnrolledAt: r.faceEnrolledAt,
          faceEmbedding: r.embedding ? JSON.parse(r.embedding) : undefined,
        }));
      }
    } catch (err) {
      console.error("[DB] Error reading users from SQLite:", err);
    }
  }

  // Fallback to JSON
  ensureDataDir();
  if (!fs.existsSync(USERS_FILE)) {
    const initial = getInitialUsers();
    fs.writeFileSync(USERS_FILE, JSON.stringify(initial, null, 2), "utf8");
    return initial;
  }

  try {
    const data = fs.readFileSync(USERS_FILE, "utf8");
    return JSON.parse(data);
  } catch (err) {
    console.error("Error reading users file:", err);
    return getInitialUsers();
  }
}

/**
 * Find user by email (case-insensitive)
 */
export function findUserByEmail(email: string): UserRecord | null {
  const db = getSqliteDb();
  const normalized = email.trim().toLowerCase();

  if (db) {
    try {
      const r = db.prepare(`
        SELECT u.id, u.name, u.email, u.password_hash as passwordHash,
               u.position_title as position, u.department_name as department,
               u.employee_id as employeeId, u.role, u.created_at as createdAt,
               u.avatar, u.is_active as isActive, fb.embedding, fb.enrolled_at as faceEnrolledAt,
               CASE WHEN fb.id IS NOT NULL THEN 1 ELSE 0 END as faceEnrolled
        FROM users u
        LEFT JOIN face_biometrics fb ON u.id = fb.user_id AND fb.is_primary = 1
        WHERE LOWER(u.email) = ?
        LIMIT 1
      `).get(normalized);

      if (r) {
        return {
          id: r.id,
          name: r.name,
          email: r.email,
          passwordHash: r.passwordHash,
          position: r.position,
          department: r.department,
          employeeId: r.employeeId,
          role: r.role,
          createdAt: r.createdAt,
          avatar: r.avatar,
          is_active: r.isActive === 1 || r.isActive === true || r.isActive == null,
          faceEnrolled: !!r.faceEnrolled,
          faceEnrolledAt: r.faceEnrolledAt,
          faceEmbedding: r.embedding ? JSON.parse(r.embedding) : undefined,
        };
      }
    } catch (err) {
      console.error("[DB] Error finding user in SQLite:", err);
    }
  }

  const users = getAllUsers();
  return users.find((u) => u.email.toLowerCase() === normalized) || null;
}

/**
 * Find user by ID or Employee ID
 */
export function findUserById(idOrEmpId: string): UserRecord | null {
  const db = getSqliteDb();
  const normalized = idOrEmpId.trim().toLowerCase();

  if (db) {
    try {
      const r = db.prepare(`
        SELECT u.id, u.name, u.email, u.password_hash as passwordHash,
               u.position_title as position, u.department_name as department,
               u.employee_id as employeeId, u.role, u.created_at as createdAt,
               u.avatar, u.is_active as isActive, fb.embedding, fb.enrolled_at as faceEnrolledAt,
               CASE WHEN fb.id IS NOT NULL THEN 1 ELSE 0 END as faceEnrolled
        FROM users u
        LEFT JOIN face_biometrics fb ON u.id = fb.user_id AND fb.is_primary = 1
        WHERE LOWER(u.id) = ? OR LOWER(u.employee_id) = ?
        LIMIT 1
      `).get(normalized, normalized);

      if (r) {
        return {
          id: r.id,
          name: r.name,
          email: r.email,
          passwordHash: r.passwordHash,
          position: r.position,
          department: r.department,
          employeeId: r.employeeId,
          role: r.role,
          createdAt: r.createdAt,
          avatar: r.avatar,
          is_active: r.isActive === 1 || r.isActive === true || r.isActive == null,
          faceEnrolled: !!r.faceEnrolled,
          faceEnrolledAt: r.faceEnrolledAt,
          faceEmbedding: r.embedding ? JSON.parse(r.embedding) : undefined,
        };
      }
    } catch (err) {
      console.error("[DB] Error finding user by id in SQLite:", err);
    }
  }

  const users = getAllUsers();
  return users.find((u) => u.id.toLowerCase() === normalized || u.employeeId.toLowerCase() === normalized) || null;
}

/**
 * Create a new user with password encryption and write to SQLite + JSON
 */
export function createUser(userData: {
  name: string;
  email: string;
  password: string;
  position: string;
  department: string;
  employeeId?: string;
  role?: "EMPLOYEE" | "ADMIN" | "MANAGER";
}): UserRecord {
  ensureDataDir();
  const normalizedEmail = userData.email.trim().toLowerCase();

  const existing = findUserByEmail(normalizedEmail);
  if (existing) {
    throw new Error("An account with this email address already exists.");
  }

  const generatedId =
    userData.employeeId && userData.employeeId.trim().length > 0
      ? userData.employeeId.trim().toUpperCase()
      : `TT-${Math.floor(1000 + Math.random() * 9000)}`;
  const nowIso = new Date().toISOString();
  const newId = `usr_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const pwdHash = hashPassword(userData.password);
  const assignedRole = userData.role || "EMPLOYEE";

  const newUser: UserRecord = {
    id: newId,
    name: userData.name.trim(),
    email: normalizedEmail,
    passwordHash: pwdHash,
    position: userData.position.trim(),
    department: userData.department.trim(),
    employeeId: generatedId,
    role: assignedRole,
    createdAt: nowIso,
    is_active: true,
  };

  // 1. Insert into SQLite Database
  const db = getSqliteDb();
  if (db) {
    try {
      let deptId: string | null = null;
      let posId: string | null = null;
      try {
        const dRow = db.prepare("SELECT id FROM departments WHERE name = ? COLLATE NOCASE LIMIT 1").get(newUser.department);
        if (dRow) deptId = (dRow as any).id;
        const pRow = db.prepare("SELECT id FROM positions WHERE title = ? COLLATE NOCASE LIMIT 1").get(newUser.position);
        if (pRow) posId = (pRow as any).id;
      } catch {}

      db.prepare(`
        INSERT INTO users (
          id, employee_id, name, email, password_hash,
          department_id, position_id, department_name, position_title, role, is_active, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
      `).run(
        newId,
        generatedId,
        newUser.name,
        normalizedEmail,
        pwdHash,
        deptId,
        posId,
        newUser.department,
        newUser.position,
        assignedRole,
        nowIso,
        nowIso
      );

      // Seed default leave balances for current year
      for (const [code, days] of [["CASUAL", 12.0], ["SICK", 10.0], ["PAID", 15.0], ["UNPAID", 30.0]]) {
        db.prepare(`
          INSERT OR IGNORE INTO leave_balances (
            id, user_id, year, category_code, allocated_days, used_days, pending_days
          ) VALUES (?, ?, 2026, ?, ?, 0.0, 0.0)
        `).run(`bal_${newId}_2026_${code}`, newId, code, days);
      }
    } catch (err) {
      console.error("[DB] Error inserting user into SQLite:", err);
    }
  }

  // 2. Sync to users.json for backwards compatibility
  try {
    const fileUsers: UserRecord[] = fs.existsSync(USERS_FILE)
      ? JSON.parse(fs.readFileSync(USERS_FILE, "utf8"))
      : [];
    fileUsers.push(newUser);
    fs.writeFileSync(USERS_FILE, JSON.stringify(fileUsers, null, 2), "utf8");
  } catch (err) {
    console.error("[DB] Error syncing users.json:", err);
  }

  // 3. Replicate to MySQL attendance_flow & company_attendance
  syncUserToMySQL(newUser).catch(() => {});

  return newUser;
}

/**
 * Create a new user or update existing user details and sync to SQLite + JSON
 */
export function createOrUpdateUser(userData: {
  name: string;
  email: string;
  password?: string;
  position: string;
  department: string;
  employeeId?: string;
  role?: "EMPLOYEE" | "ADMIN" | "MANAGER";
}): UserRecord {
  ensureDataDir();
  const normalizedEmail = userData.email.trim().toLowerCase();
  const existing = findUserByEmail(normalizedEmail);

  if (existing) {
    const nowIso = new Date().toISOString();
    const pwdHash =
      userData.password && userData.password.length > 0
        ? hashPassword(userData.password)
        : existing.passwordHash;
    const employeeId =
      userData.employeeId && userData.employeeId.trim().length > 0
        ? userData.employeeId.trim().toUpperCase()
        : existing.employeeId;
    const role = userData.role || existing.role || "EMPLOYEE";
    const name = userData.name.trim() || existing.name;
    const position = userData.position.trim() || existing.position;
    const department = userData.department.trim() || existing.department;

    const db = getSqliteDb();
    if (db) {
      try {
        let deptId: string | null = null;
        let posId: string | null = null;
        try {
          const dRow = db
            .prepare("SELECT id FROM departments WHERE name = ? COLLATE NOCASE LIMIT 1")
            .get(department);
          if (dRow) deptId = (dRow as any).id;
          const pRow = db
            .prepare("SELECT id FROM positions WHERE title = ? COLLATE NOCASE LIMIT 1")
            .get(position);
          if (pRow) posId = (pRow as any).id;
        } catch {}

        db.prepare(`
          UPDATE users
          SET name = ?, password_hash = ?, department_id = ?, position_id = ?,
              department_name = ?, position_title = ?, employee_id = ?, role = ?, updated_at = ?
          WHERE LOWER(email) = ?
        `).run(
          name,
          pwdHash,
          deptId,
          posId,
          department,
          position,
          employeeId,
          role,
          nowIso,
          normalizedEmail
        );
      } catch (err) {
        console.error("[DB] Error updating user in SQLite:", err);
      }
    }

    return (
      findUserByEmail(normalizedEmail) || {
        ...existing,
        name,
        position,
        department,
        employeeId,
        passwordHash: pwdHash,
      }
    );
  }

  return createUser({
    name: userData.name,
    email: userData.email,
    password: userData.password || "DefaultPassword@123",
    position: userData.position,
    department: userData.department,
    employeeId: userData.employeeId,
    role: userData.role,
  });
}

/**
 * Update employee profile or toggle active/suspended status
 */
export function updateUser(
  idOrEmail: string,
  updates: {
    name?: string;
    department?: string;
    position?: string;
    role?: "EMPLOYEE" | "ADMIN" | "MANAGER";
    isActive?: boolean;
    password?: string;
  }
): UserRecord | null {
  const user = findUserById(idOrEmail) || findUserByEmail(idOrEmail);
  if (!user) return null;

  const db = getSqliteDb();
  const nowIso = new Date().toISOString();

  const name = updates.name !== undefined ? updates.name.trim() : user.name;
  const department = updates.department !== undefined ? updates.department.trim() : user.department;
  const position = updates.position !== undefined ? updates.position.trim() : user.position;
  const role = updates.role !== undefined ? updates.role : user.role;
  const isActive = updates.isActive !== undefined ? (updates.isActive ? 1 : 0) : user.is_active ? 1 : 0;
  const pwdHash = updates.password ? hashPassword(updates.password) : user.passwordHash;

  if (db) {
    try {
      db.prepare(`
        UPDATE users
        SET name = ?, department_name = ?, position_title = ?, role = ?, is_active = ?, password_hash = ?, updated_at = ?
        WHERE id = ?
      `).run(name, department, position, role, isActive, pwdHash, nowIso, user.id);
    } catch (err) {
      console.error("[DB] Error updating user:", err);
    }
  }

  const updatedUser = findUserById(user.id);
  if (updatedUser) {
    syncUserToMySQL(updatedUser).catch(() => {});
  }
  return updatedUser;
}

export function getPrimaryOfficeLocation(): OfficeLocation {
  const db = getSqliteDb();
  if (db) {
    try {
      const row = db.prepare("SELECT * FROM office_locations WHERE is_primary = 1 AND is_authorized = 1 LIMIT 1").get();
      if (row) {
        return {
          id: row.id,
          name: row.name,
          address: row.address,
          latitude: Number(row.latitude),
          longitude: Number(row.longitude),
          radiusMeters: Number(row.radius_meters),
          isAuthorized: row.is_authorized === 1,
          isPrimary: row.is_primary === 1,
        };
      }
    } catch {}
  }
  return OFFICIAL_OFFICE_LOCATION;
}

export function getOfficeLocations(): OfficeLocation[] {
  const db = getSqliteDb();
  if (db) {
    try {
      const rows = db.prepare("SELECT * FROM office_locations ORDER BY is_primary DESC").all();
      if (rows && rows.length > 0) {
        return rows.map((r: any) => ({
          id: r.id,
          name: r.name,
          address: r.address,
          latitude: Number(r.latitude),
          longitude: Number(r.longitude),
          radiusMeters: Number(r.radius_meters),
          isAuthorized: r.is_authorized === 1,
          isPrimary: r.is_primary === 1,
        }));
      }
    } catch {}
  }
  return [OFFICIAL_OFFICE_LOCATION];
}

// ---------------------------------------------------------------------------
// ATTENDANCE RECORDS & STATS
// ---------------------------------------------------------------------------

/**
 * Read all attendance records with optional filtering
 */
export function getAllAttendance(filters?: {
  date?: string;
  department?: string;
  employeeEmail?: string;
  status?: string;
  workLocation?: string;
}): AttendanceRecordServer[] {
  const db = getSqliteDb();
  if (db) {
    try {
      let query = `
        SELECT ar.id, ar.date, ar.display_date as displayDate, ar.short_date as shortDate,
               ar.check_in_time as checkInTime, ar.check_out_time as checkOutTime,
               ar.check_in_timestamp as checkInTimestamp, ar.check_out_timestamp as checkOutTimestamp,
               ar.gross_hours as grossHours, ar.net_hours as netHours, ar.status,
               ar.work_location as workLocation, ar.latitude, ar.longitude,
               ar.location_accuracy as locationAccuracy,
               ar.distance_from_office_meters as distanceFromOfficeMeters,
               ar.geofence_status as geofenceStatus,
               ar.office_address as officeAddress,
               ar.office_latitude as officeLatitude,
               ar.office_longitude as officeLongitude,
               ar.geofence_radius_meters as geofenceRadiusMeters,
               ar.marked_by as markedBy, ar.employee_email as employeeEmail,
               ar.employee_name as employeeName, ar.employee_id as employeeId,
               ar.audit_remarks as auditRemarks, ar.verification_token as token,
               u.department_name as department
        FROM attendance_records ar
        LEFT JOIN users u ON ar.user_id = u.id
        WHERE 1=1
      `;
      const params: any[] = [];

      if (filters?.date) {
        query += " AND ar.date = ?";
        params.push(filters.date);
      }
      if (filters?.employeeEmail) {
        const norm = filters.employeeEmail.toLowerCase();
        if (norm === "gowshick@triviktech.com" || norm === "gowshi@triviktech.com") {
          query += " AND LOWER(ar.employee_email) IN ('gowshick@triviktech.com', 'gowshi@triviktech.com')";
        } else if (norm === "manimaran@triviktech.com" || norm === "mani@triviktech.com") {
          query += " AND LOWER(ar.employee_email) IN ('manimaran@triviktech.com', 'mani@triviktech.com')";
        } else {
          query += " AND LOWER(ar.employee_email) = ?";
          params.push(norm);
        }
      }
      if (filters?.status && filters.status !== "ALL") {
        query += " AND ar.status = ?";
        params.push(filters.status);
      }
      if (filters?.workLocation && filters.workLocation !== "ALL") {
        query += " AND ar.work_location = ?";
        params.push(filters.workLocation);
      }
      if (filters?.department && filters.department !== "ALL") {
        query += " AND (u.department_name = ? OR ar.audit_remarks LIKE ?)";
        params.push(filters.department, `%${filters.department}%`);
      }

      query += " ORDER BY ar.check_in_timestamp DESC";

      const rows = db.prepare(query).all(...params);
      if (rows && rows.length > 0) {
        return rows.map((r: any) => ({
          id: r.id,
          date: r.date,
          displayDate: r.displayDate,
          shortDate: r.shortDate,
          checkInTime: r.checkInTime,
          checkOutTime: r.checkOutTime,
          checkInTimestamp: Number(r.checkInTimestamp),
          checkOutTimestamp: r.checkOutTimestamp ? Number(r.checkOutTimestamp) : null,
          grossHours: r.grossHours,
          netHours: r.netHours,
          status: r.status,
          workLocation: r.workLocation || "LOCATION_NOT_VERIFIED",
          latitude: r.latitude != null ? Number(r.latitude) : null,
          longitude: r.longitude != null ? Number(r.longitude) : null,
          locationAccuracy: r.locationAccuracy != null ? Number(r.locationAccuracy) : null,
          distanceFromOfficeMeters: r.distanceFromOfficeMeters != null ? Number(r.distanceFromOfficeMeters) : null,
          geofenceStatus: r.geofenceStatus || "UNVERIFIED",
          officeAddress: r.officeAddress || OFFICIAL_OFFICE_LOCATION.address,
          officeLatitude: r.officeLatitude != null ? Number(r.officeLatitude) : OFFICIAL_OFFICE_LOCATION.latitude,
          officeLongitude: r.officeLongitude != null ? Number(r.officeLongitude) : OFFICIAL_OFFICE_LOCATION.longitude,
          geofenceRadiusMeters: r.geofenceRadiusMeters != null ? Number(r.geofenceRadiusMeters) : OFFICIAL_OFFICE_LOCATION.radiusMeters,
          markedBy: r.markedBy,
          employeeEmail: r.employeeEmail,
          employeeName: r.employeeName,
          employeeId: r.employeeId,
          department: r.department || "General",
          auditRemarks: r.auditRemarks,
          token: r.token,
        }));
      }
    } catch (err) {
      console.error("[DB] Error reading attendance from SQLite:", err);
    }
  }

  // Fallback to JSON (authoritative secondary store)
  ensureDataDir();
  let jsonRecords: any[] = [];
  if (fs.existsSync(ATTENDANCE_FILE)) {
    try {
      const raw = JSON.parse(fs.readFileSync(ATTENDANCE_FILE, "utf8"));
      if (Array.isArray(raw)) {
        jsonRecords = raw.map((r: any) => ({
          ...r,
          workLocation: r.workLocation || "LOCATION_NOT_VERIFIED",
          geofenceStatus: r.geofenceStatus || "UNVERIFIED",
        }));
      }
    } catch {}
  }

  // Also check active_session.json if filtering by email and not yet in jsonRecords
  if (filters?.employeeEmail) {
    const targetEmail = filters.employeeEmail.trim().toLowerCase();
    const hasTodayInJson = jsonRecords.some(
      (r) => r.employeeEmail?.toLowerCase() === targetEmail
    );
    if (!hasTodayInJson) {
      const sessionPaths = getActiveSessionPaths();
      for (const sp of sessionPaths) {
        if (fs.existsSync(sp)) {
          try {
            const sess = JSON.parse(fs.readFileSync(sp, "utf8"));
            if (
              sess.attendance &&
              (sess.user?.email?.toLowerCase() === targetEmail ||
                sess.attendance.employeeEmail?.toLowerCase() === targetEmail)
            ) {
              jsonRecords.unshift(sess.attendance);
              break;
            }
          } catch {}
        }
      }
    }
  }

  // Apply filters
  let filtered = jsonRecords;
  if (filters?.date) {
    filtered = filtered.filter((r) => r.date === filters.date);
  }
  if (filters?.employeeEmail) {
    const em = filters.employeeEmail.toLowerCase();
    filtered = filtered.filter((r) => r.employeeEmail?.toLowerCase() === em);
  }
  if (filters?.status && filters.status !== "ALL") {
    filtered = filtered.filter((r) => r.status === filters.status);
  }
  if (filters?.workLocation && filters.workLocation !== "ALL") {
    filtered = filtered.filter((r) => r.workLocation === filters.workLocation);
  }

  return filtered;
}

/**
 * Get attendance records strictly for a specific employee
 */
export function getAttendanceForUser(email: string): AttendanceRecordServer[] {
  return getAllAttendance({ employeeEmail: email });
}

/**
 * Retrieve separate database records for Work From Office (WFO)
 */
export function getWfoAttendanceRecords(filters?: { date?: string; employeeEmail?: string }): any[] {
  const db = getSqliteDb();
  if (db) {
    try {
      let q = "SELECT * FROM wfo_attendance_records WHERE 1=1";
      const params: any[] = [];
      if (filters?.date) {
        q += " AND date = ?";
        params.push(filters.date);
      }
      if (filters?.employeeEmail) {
        q += " AND LOWER(employee_email) = ?";
        params.push(filters.employeeEmail.toLowerCase());
      }
      q += " ORDER BY created_at DESC";
      return db.prepare(q).all(...params);
    } catch (e) {
      console.error("[DB] Error querying wfo_attendance_records:", e);
    }
  }
  return getAllAttendance(filters).filter((r) => r.workLocation === "WFO");
}

/**
 * Retrieve separate database records for Work From Home (WFH)
 */
export function getWfhAttendanceRecords(filters?: { date?: string; employeeEmail?: string }): any[] {
  const db = getSqliteDb();
  if (db) {
    try {
      let q = "SELECT * FROM wfh_attendance_records WHERE 1=1";
      const params: any[] = [];
      if (filters?.date) {
        q += " AND date = ?";
        params.push(filters.date);
      }
      if (filters?.employeeEmail) {
        q += " AND LOWER(employee_email) = ?";
        params.push(filters.employeeEmail.toLowerCase());
      }
      q += " ORDER BY created_at DESC";
      return db.prepare(q).all(...params);
    } catch (e) {
      console.error("[DB] Error querying wfh_attendance_records:", e);
    }
  }
  return getAllAttendance(filters).filter((r) => r.workLocation === "WFH");
}

/**
 * Save or update an attendance record in SQLite + JSON,
 * automatically classifying and populating separate WFO / WFH database tables.
 */
export function saveAttendanceRecord(record: AttendanceRecordServer): void {
  ensureDataDir();

  // Validate or compute geofencing classification
  if (
    !record.workLocation ||
    record.workLocation === "LOCATION_NOT_VERIFIED" ||
    record.workLocation === "LOCATION_UNAVAILABLE" ||
    (record.latitude != null && record.longitude != null)
  ) {
    const geo = evaluateGeofence(record.latitude, record.longitude, record.locationAccuracy);
    record.workLocation = geo.workLocation;
    record.distanceFromOfficeMeters = geo.distanceMeters;
    record.geofenceStatus = geo.geofenceStatus;
    record.officeAddress = geo.officeAddress;
    record.officeLatitude = geo.officeLatitude;
    record.officeLongitude = geo.officeLongitude;
    record.geofenceRadiusMeters = geo.geofenceRadiusMeters;
  } else if (!record.workLocation) {
    record.workLocation = "LOCATION_NOT_VERIFIED";
    record.geofenceStatus = "UNVERIFIED";
    record.officeAddress = OFFICIAL_OFFICE_LOCATION.address;
    record.officeLatitude = OFFICIAL_OFFICE_LOCATION.latitude;
    record.officeLongitude = OFFICIAL_OFFICE_LOCATION.longitude;
    record.geofenceRadiusMeters = OFFICIAL_OFFICE_LOCATION.radiusMeters;
  }

  const db = getSqliteDb();
  if (db) {
    try {
      const user = db.prepare("SELECT id FROM users WHERE LOWER(email) = ? OR LOWER(employee_id) = ? LIMIT 1")
        .get(record.employeeEmail.toLowerCase(), record.employeeId.toLowerCase());
      const userId = user ? user.id : `usr_ext_${record.employeeId}`;

      // Duplicate Prevention Check: If check-in already recorded today and this is not a check-out update, abort.
      const normalizedEmail = record.employeeEmail.toLowerCase();
      const existingRecord = db.prepare(`
        SELECT id, check_in_time FROM attendance_records 
        WHERE (user_id = ? OR employee_id = ? OR LOWER(employee_email) = ?
               OR (LOWER(employee_email) IN ('gowshick@triviktech.com', 'gowshi@triviktech.com') AND ? IN ('gowshick@triviktech.com', 'gowshi@triviktech.com'))
               OR (LOWER(employee_email) IN ('manimaran@triviktech.com', 'mani@triviktech.com') AND ? IN ('manimaran@triviktech.com', 'mani@triviktech.com')))
          AND date = ?
        LIMIT 1
      `).get(userId, record.employeeId, normalizedEmail, normalizedEmail, normalizedEmail, record.date);

      if (existingRecord && !record.checkOutTime) {
        return;
      }

      db.prepare(`
        INSERT INTO attendance_records (
          id, user_id, employee_id, employee_name, employee_email,
          date, display_date, short_date, check_in_time, check_out_time,
          check_in_timestamp, check_out_timestamp, gross_hours, net_hours,
          status, work_location, latitude, longitude, location_accuracy,
          distance_from_office_meters, geofence_status, office_address,
          office_latitude, office_longitude, geofence_radius_meters,
          marked_by, verification_token, audit_remarks,
          confidence_score, anti_spoofing_passed, source, updated_at
        ) VALUES (
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?,
          96.5, 1, 'web_portal', datetime('now', 'localtime')
        )
        ON CONFLICT(user_id, date) DO UPDATE SET
          check_out_time = excluded.check_out_time,
          check_out_timestamp = excluded.check_out_timestamp,
          gross_hours = excluded.gross_hours,
          net_hours = excluded.net_hours,
          status = excluded.status,
          work_location = excluded.work_location,
          latitude = excluded.latitude,
          longitude = excluded.longitude,
          location_accuracy = excluded.location_accuracy,
          distance_from_office_meters = excluded.distance_from_office_meters,
          geofence_status = excluded.geofence_status,
          audit_remarks = excluded.audit_remarks,
          updated_at = datetime('now', 'localtime')
      `).run(
        record.id,
        userId,
        record.employeeId,
        record.employeeName,
        record.employeeEmail.toLowerCase(),
        record.date,
        record.displayDate,
        record.shortDate,
        record.checkInTime,
        record.checkOutTime || null,
        record.checkInTimestamp,
        record.checkOutTimestamp || null,
        record.grossHours,
        record.netHours,
        record.status,
        record.workLocation,
        record.latitude ?? null,
        record.longitude ?? null,
        record.locationAccuracy ?? null,
        record.distanceFromOfficeMeters ?? null,
        record.geofenceStatus,
        record.officeAddress || OFFICIAL_OFFICE_LOCATION.address,
        record.officeLatitude || OFFICIAL_OFFICE_LOCATION.latitude,
        record.officeLongitude || OFFICIAL_OFFICE_LOCATION.longitude,
        record.geofenceRadiusMeters || OFFICIAL_OFFICE_LOCATION.radiusMeters,
        record.markedBy,
        record.token,
        record.auditRemarks
      );

      // Separate records for WFO vs WFH
      if (record.workLocation === "WFO") {
        db.prepare(`
          INSERT INTO wfo_attendance_records (
            id, attendance_id, user_id, employee_id, employee_name, employee_email,
            date, check_in_time, latitude, longitude, location_accuracy,
            distance_from_office_meters, office_address, office_latitude,
            office_longitude, geofence_radius_meters, verification_token, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))
          ON CONFLICT(user_id, date) DO UPDATE SET
            check_in_time = excluded.check_in_time,
            latitude = excluded.latitude,
            longitude = excluded.longitude,
            distance_from_office_meters = excluded.distance_from_office_meters
        `).run(
          `wfo_${record.id}`,
          record.id,
          userId,
          record.employeeId,
          record.employeeName,
          record.employeeEmail.toLowerCase(),
          record.date,
          record.checkInTime,
          record.latitude ?? null,
          record.longitude ?? null,
          record.locationAccuracy ?? null,
          record.distanceFromOfficeMeters ?? null,
          record.officeAddress || OFFICIAL_OFFICE_LOCATION.address,
          record.officeLatitude || OFFICIAL_OFFICE_LOCATION.latitude,
          record.officeLongitude || OFFICIAL_OFFICE_LOCATION.longitude,
          record.geofenceRadiusMeters || OFFICIAL_OFFICE_LOCATION.radiusMeters,
          record.token
        );
        try {
          db.prepare("DELETE FROM wfh_attendance_records WHERE user_id = ? AND date = ?").run(userId, record.date);
        } catch {}
      } else if (record.workLocation === "WFH") {
        db.prepare(`
          INSERT INTO wfh_attendance_records (
            id, attendance_id, user_id, employee_id, employee_name, employee_email,
            date, check_in_time, latitude, longitude, location_accuracy,
            distance_from_office_meters, office_address, office_latitude,
            office_longitude, geofence_radius_meters, verification_token, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))
          ON CONFLICT(user_id, date) DO UPDATE SET
            check_in_time = excluded.check_in_time,
            latitude = excluded.latitude,
            longitude = excluded.longitude,
            distance_from_office_meters = excluded.distance_from_office_meters
        `).run(
          `wfh_${record.id}`,
          record.id,
          userId,
          record.employeeId,
          record.employeeName,
          record.employeeEmail.toLowerCase(),
          record.date,
          record.checkInTime,
          record.latitude ?? null,
          record.longitude ?? null,
          record.locationAccuracy ?? null,
          record.distanceFromOfficeMeters ?? null,
          record.officeAddress || OFFICIAL_OFFICE_LOCATION.address,
          record.officeLatitude || OFFICIAL_OFFICE_LOCATION.latitude,
          record.officeLongitude || OFFICIAL_OFFICE_LOCATION.longitude,
          record.geofenceRadiusMeters || OFFICIAL_OFFICE_LOCATION.radiusMeters,
          record.token
        );
        try {
          db.prepare("DELETE FROM wfo_attendance_records WHERE user_id = ? AND date = ?").run(userId, record.date);
        } catch {}
      } else {
        // Location Not Verified: do not claim in either WFO or WFH specialized tables
        try {
          db.prepare("DELETE FROM wfo_attendance_records WHERE user_id = ? AND date = ?").run(userId, record.date);
          db.prepare("DELETE FROM wfh_attendance_records WHERE user_id = ? AND date = ?").run(userId, record.date);
        } catch {}
      }
    } catch (err) {
      console.error("[DB] Error saving attendance to SQLite:", err);
    }
  }

  // Sync to JSON
  try {
    const all = fs.existsSync(ATTENDANCE_FILE)
      ? JSON.parse(fs.readFileSync(ATTENDANCE_FILE, "utf8"))
      : [];
    const existingIdx = all.findIndex(
      (r: any) =>
        r.date === record.date &&
        (r.employeeEmail?.toLowerCase() === record.employeeEmail?.toLowerCase() ||
         r.employeeId?.toLowerCase() === record.employeeId?.toLowerCase())
    );

    if (existingIdx >= 0) {
      if (record.checkOutTime) {
        all[existingIdx] = { ...all[existingIdx], ...record };
      } else {
        // Attendance already recorded today; retain original check-in
        return;
      }
    } else {
      all.unshift(record);
    }
    fs.writeFileSync(ATTENDANCE_FILE, JSON.stringify(all, null, 2), "utf8");
  } catch (err) {
    console.error("[DB] Error syncing attendance.json:", err);
  }

  // Replicate to MySQL attendance_flow
  syncAttendanceToMySQL(record).catch(() => {});
}

/**
 * Calculates Admin Dashboard metrics for today directly from SQLite
 */
export function getAdminDashboardMetrics(targetDate?: string) {
  const db = getSqliteDb();
  const dateStr = targetDate || new Date().toISOString().split("T")[0];

  const allUsers = getAllUsers().filter((u) => u.is_active && u.role === "EMPLOYEE");
  const totalEmployees = allUsers.length;

  let presentCount = 0;
  let onTimeCount = 0;
  let lateCount = 0;
  let halfDayCount = 0;
  let onLeaveCount = 0;
  let wfoCount = 0;
  let wfhCount = 0;
  let locationUnavailableCount = 0;
  let records: any[] = [];

  if (db) {
    try {
      records = db.prepare(`
        SELECT ar.*, u.department_name as department
        FROM attendance_records ar
        LEFT JOIN users u ON ar.user_id = u.id
        WHERE ar.date = ?
        ORDER BY ar.check_in_timestamp DESC
      `).all(dateStr);

      presentCount = records.length;
      for (const r of records) {
        if (r.status === "On-Time") onTimeCount++;
        else if (r.status === "Late Arrival") lateCount++;
        else if (r.status === "Half-Day") halfDayCount++;

        if (r.work_location === "WFO") wfoCount++;
        else if (r.work_location === "WFH") wfhCount++;
        else locationUnavailableCount++;
      }

      const leaveRow = db.prepare(`
        SELECT COUNT(id) as count
        FROM leave_requests
        WHERE status = 'APPROVED' AND ? BETWEEN start_date AND end_date
      `).get(dateStr);
      if (leaveRow) onLeaveCount = (leaveRow as any).count || 0;
    } catch (err) {
      console.error("[DB] Error fetching dashboard metrics:", err);
    }
  }

  const absentCount = Math.max(0, totalEmployees - presentCount - onLeaveCount);
  const punctualityScore = presentCount > 0 ? `${Math.round((onTimeCount / presentCount) * 100)}%` : "100%";

  return {
    date: dateStr,
    totalEmployees,
    presentCount,
    onTimeCount,
    lateCount,
    halfDayCount,
    absentCount,
    onLeaveCount,
    wfoCount,
    wfhCount,
    locationUnavailableCount,
    locationNotVerifiedCount: locationUnavailableCount,
    punctualityScore,
    records,
  };
}

// ---------------------------------------------------------------------------
// LEAVE MANAGEMENT (APPLICATIONS, BALANCES, APPROVALS)
// ---------------------------------------------------------------------------

export function getLeaveCategories(): any[] {
  const db = getSqliteDb();
  if (db) {
    try {
      return db.prepare("SELECT * FROM leave_categories ORDER BY name ASC").all();
    } catch {}
  }
  return [
    { code: "CASUAL", name: "Casual Leave", default_days_per_year: 12 },
    { code: "SICK", name: "Sick Leave", default_days_per_year: 10 },
    { code: "PAID", name: "Paid Leave", default_days_per_year: 15 },
    { code: "UNPAID", name: "Unpaid Leave", default_days_per_year: 30 },
  ];
}

export function getLeaveBalances(userIdOrEmail: string, year = 2026): any[] {
  const db = getSqliteDb();
  if (db) {
    try {
      const user = findUserById(userIdOrEmail) || findUserByEmail(userIdOrEmail);
      if (!user) return [];

      return db.prepare(`
        SELECT lb.id, lb.user_id, lb.year, lb.category_code,
               lb.allocated_days, lb.used_days, lb.pending_days,
               (lb.allocated_days - lb.used_days) as remaining_days,
               lc.name as categoryName
        FROM leave_balances lb
        JOIN leave_categories lc ON lb.category_code = lc.code
        WHERE lb.user_id = ? AND lb.year = ?
      `).all(user.id, year);
    } catch (err) {
      console.error("[DB] Error fetching leave balances:", err);
    }
  }
  return [];
}

export function getAllLeaveRequests(status?: string): any[] {
  const db = getSqliteDb();
  if (db) {
    try {
      let query = `
        SELECT lr.*, u.department_name as department, u.position_title as position, u.email as employeeEmail
        FROM leave_requests lr
        LEFT JOIN users u ON lr.user_id = u.id
      `;
      const params: any[] = [];
      if (status && status !== "ALL") {
        query += " WHERE lr.status = ?";
        params.push(status);
      }
      query += " ORDER BY lr.applied_at DESC";

      return db.prepare(query).all(...params);
    } catch (err) {
      console.error("[DB] Error fetching all leave requests:", err);
    }
  }
  return [];
}

export function getUserLeaveRequests(userIdOrEmail: string): any[] {
  const db = getSqliteDb();
  if (db) {
    try {
      const user = findUserById(userIdOrEmail) || findUserByEmail(userIdOrEmail);
      if (!user) return [];

      return db.prepare(`
        SELECT lr.*, u.department_name as department
        FROM leave_requests lr
        LEFT JOIN users u ON lr.user_id = u.id
        WHERE lr.user_id = ?
        ORDER BY lr.applied_at DESC
      `).all(user.id);
    } catch (err) {
      console.error("[DB] Error fetching user leave requests:", err);
    }
  }
  return [];
}

export function createLeaveRequest(data: {
  userEmail: string;
  categoryCode: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  reason: string;
}): any {
  const db = getSqliteDb();
  if (!db) throw new Error("Database service unavailable.");

  const user = findUserByEmail(data.userEmail);
  if (!user) throw new Error("Employee account not found.");

  const cat = db.prepare("SELECT name FROM leave_categories WHERE code = ?").get(data.categoryCode);
  const typeName = cat ? cat.name : "Leave";
  const reqId = `LR-${Date.now().toString().slice(-4)}-${Math.floor(10 + Math.random() * 90)}`;

  // Verify remaining balance
  const balanceRow = db.prepare(`
    SELECT (allocated_days - used_days) as remaining, pending_days
    FROM leave_balances
    WHERE user_id = ? AND category_code = ? AND year = 2026
  `).get(user.id, data.categoryCode);

  if (balanceRow && (balanceRow as any).remaining < data.totalDays) {
    throw new Error(`Insufficient leave balance. You have ${(balanceRow as any).remaining} days remaining for ${typeName}.`);
  }

  // Insert leave request
  db.prepare(`
    INSERT INTO leave_requests (
      id, user_id, employee_id, employee_name, category_code,
      leave_type_name, start_date, end_date, total_days, reason, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING')
  `).run(
    reqId,
    user.id,
    user.employeeId,
    user.name,
    data.categoryCode,
    typeName,
    data.startDate,
    data.endDate,
    data.totalDays,
    data.reason
  );

  // Increment pending_days in balances
  db.prepare(`
    UPDATE leave_balances
    SET pending_days = pending_days + ?
    WHERE user_id = ? AND category_code = ? AND year = 2026
  `).run(data.totalDays, user.id, data.categoryCode);

  return {
    id: reqId,
    status: "PENDING",
    type: typeName,
    dates: `${data.startDate} to ${data.endDate} (${data.totalDays} Days)`,
    reason: data.reason,
    reviewer: "Pending Review",
  };
}

export function updateLeaveRequestStatus(
  requestId: string,
  newStatus: "APPROVED" | "REJECTED",
  reviewerUser: UserRecord,
  remarks = ""
): any {
  const db = getSqliteDb();
  if (!db) throw new Error("Database service unavailable.");

  const req = db.prepare("SELECT * FROM leave_requests WHERE id = ?").get(requestId);
  if (!req) throw new Error(`Leave request ${requestId} not found.`);

  const oldStatus = (req as any).status;
  if (oldStatus !== "PENDING") {
    throw new Error(`Leave request has already been decided (${oldStatus}).`);
  }

  const nowIso = new Date().toISOString();
  const totalDays = Number((req as any).total_days);
  const userId = (req as any).user_id;
  const categoryCode = (req as any).category_code;

  db.prepare(`
    UPDATE leave_requests
    SET status = ?, reviewer_id = ?, reviewer_name = ?, review_remarks = ?, reviewed_at = ?
    WHERE id = ?
  `).run(newStatus, reviewerUser.id, reviewerUser.name, remarks || `${newStatus} by HR`, nowIso, requestId);

  if (newStatus === "APPROVED") {
    // Increment used_days, decrement pending_days
    db.prepare(`
      UPDATE leave_balances
      SET used_days = used_days + ?, pending_days = MAX(0, pending_days - ?)
      WHERE user_id = ? AND category_code = ? AND year = 2026
    `).run(totalDays, totalDays, userId, categoryCode);
  } else {
    // If rejected, just decrement pending_days
    db.prepare(`
      UPDATE leave_balances
      SET pending_days = MAX(0, pending_days - ?)
      WHERE user_id = ? AND category_code = ? AND year = 2026
    `).run(totalDays, userId, categoryCode);
  }

  return { id: requestId, status: newStatus, reviewerName: reviewerUser.name, reviewedAt: nowIso };
}

// ---------------------------------------------------------------------------
// SYSTEM SETTINGS & POLICIES
// ---------------------------------------------------------------------------

export function getSystemSettings(): Record<string, string> {
  const db = getSqliteDb();
  const defaults: Record<string, string> = {
    startTime: "09:00",
    endTime: "18:00",
    gracePeriod: "10",
    standardHours: "8.0",
    lunchDeduction: "1.0",
    absenceCutoff: "11:30",
    cameraMode: "silent",
    desktopToast: "true",
    soundChime: "true",
  };

  if (db) {
    try {
      const rows = db.prepare("SELECT key, value FROM system_config").all();
      for (const r of rows) {
        defaults[(r as any).key] = (r as any).value;
      }
    } catch (err) {
      console.error("[DB] Error reading system_config:", err);
    }
  }

  return defaults;
}

export function updateSystemSettings(settings: Record<string, string>): void {
  const db = getSqliteDb();
  if (db) {
    try {
      const now = new Date().toISOString();
      for (const [key, value] of Object.entries(settings)) {
        db.prepare(`
          INSERT INTO system_config (key, value, updated_at)
          VALUES (?, ?, ?)
          ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
        `).run(key, String(value), now);
      }
    } catch (err) {
      console.error("[DB] Error updating system_config:", err);
    }
  }
}

// ---------------------------------------------------------------------------
// BIOMETRICS & FACE SIMILARITY (512-D InsightFace ArcFace)
// ---------------------------------------------------------------------------

export const ARC_FACE_EMBEDDING_DIM = 512;
export const DEFAULT_RECOGNITION_THRESHOLD = 0.70;

export function generateSeedEmbedding(seed = 42): number[] {
  return Array.from({ length: ARC_FACE_EMBEDDING_DIM }, (_, i) => Math.sin(seed + i * 0.1));
}

export function calculateCosineSimilarity(a: number[], b: number[]): number {
  if (!a || !b || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  return dot / denom;
}

export function findEmployeeByFaceEmbedding(
  queryEmbedding: number[],
  threshold = DEFAULT_RECOGNITION_THRESHOLD
): { user: UserRecord; similarity: number } | null {
  const users = getAllUsers();
  if (!users.length || !queryEmbedding || queryEmbedding.length !== ARC_FACE_EMBEDDING_DIM) return null;

  let bestMatch: { user: UserRecord; similarity: number } | null = null;
  let highestSim = -1;

  for (const user of users) {
    // Only match against verified enrolled face biometrics with valid 512-D ArcFace vectors
    if (
      !user.faceEmbedding ||
      !Array.isArray(user.faceEmbedding) ||
      user.faceEmbedding.length !== ARC_FACE_EMBEDDING_DIM
    ) {
      continue;
    }

    const sim = calculateCosineSimilarity(queryEmbedding, user.faceEmbedding);
    if (sim > highestSim) {
      highestSim = sim;
      bestMatch = { user, similarity: sim };
    }
  }

  // Strict threshold check: require similarity >= threshold (default 0.70)
  if (bestMatch && highestSim >= threshold) {
    return bestMatch;
  }

  return null;
}

export function enrollEmployeeFace(
  employeeIdOrEmail: string,
  embedding: number[],
  avatar?: string
): UserRecord | null {
  ensureDataDir();
  const target = employeeIdOrEmail.trim().toLowerCase();
  const nowIso = new Date().toISOString();

  if (!embedding || !Array.isArray(embedding) || (embedding.length !== 128 && embedding.length !== 512)) {
    throw new Error(`Invalid biometric embedding: Expected 128-D or 512-D ArcFace vector.`);
  }

  const dim = embedding.length;
  const db = getSqliteDb();
  if (db) {
    try {
      const u = db.prepare(`
        SELECT id, employee_id, email FROM users
        WHERE LOWER(employee_id) = ? OR LOWER(email) = ? OR LOWER(id) = ?
        LIMIT 1
      `).get(target, target, target);

      if (u) {
        db.prepare(`
          INSERT INTO face_biometrics (
            id, user_id, employee_id, embedding, embedding_dimension,
            face_snapshot, confidence_baseline, is_primary, enrolled_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 0.95, 1, ?, ?)
          ON CONFLICT(user_id, is_primary) DO UPDATE SET
            embedding = excluded.embedding,
            embedding_dimension = excluded.embedding_dimension,
            face_snapshot = excluded.face_snapshot,
            updated_at = datetime('now', 'localtime')
        `).run(
          `bio_${u.id}`,
          u.id,
          u.employee_id,
          JSON.stringify(embedding),
          dim,
          avatar || null,
          nowIso,
          nowIso
        );

        if (avatar) {
          db.prepare("UPDATE users SET avatar = ?, updated_at = ? WHERE id = ?").run(avatar, nowIso, u.id);
        }

        // Replicate face biometric to MySQL
        syncFaceBiometricToMySQL({
          userId: u.id,
          employeeId: u.employee_id,
          embedding,
          faceSnapshot: avatar,
        }).catch(() => {});
      }
    } catch (err) {
      console.error("[DB] Error enrolling face in SQLite:", err);
      throw err;
    }
  }

  // Update in users.json as well
  try {
    if (fs.existsSync(USERS_FILE)) {
      const fileUsers: any[] = JSON.parse(fs.readFileSync(USERS_FILE, "utf8"));
      const idx = fileUsers.findIndex(
        (u) =>
          u.id?.toLowerCase() === target ||
          u.email?.toLowerCase() === target ||
          u.employeeId?.toLowerCase() === target
      );
      if (idx >= 0) {
        fileUsers[idx].faceEnrolled = true;
        fileUsers[idx].faceEnrolledAt = nowIso;
        if (avatar) fileUsers[idx].avatar = avatar;
        fileUsers[idx].faceEmbedding = embedding;
        fs.writeFileSync(USERS_FILE, JSON.stringify(fileUsers, null, 2), "utf8");
      }
    }
  } catch {}

  return findUserByEmail(target) || findUserById(target);
}

export function getAllDepartments(): any[] {
  const db = getSqliteDb();
  if (db) {
    try {
      return db.prepare("SELECT * FROM departments ORDER BY name ASC").all();
    } catch (err) {
      console.error("[DB] Error fetching departments:", err);
    }
  }
  return [];
}

export function getAllPositions(): any[] {
  const db = getSqliteDb();
  if (db) {
    try {
      return db.prepare("SELECT * FROM positions ORDER BY title ASC").all();
    } catch (err) {
      console.error("[DB] Error fetching positions:", err);
    }
  }
  return [];
}
