// Centralized Attendance & Employee Storage Utility
// Strict User-Isolated Storage for TRIVIK TECHNOLOGY Attendance Portal
import { evaluateClientGeofence } from "@/lib/geolocation";
import { isHolidayOrSunday, getHolidayDetails } from "@/lib/holidays";

export interface AttendanceRecord {
  id: string;
  date: string; // ISO format: "YYYY-MM-DD"
  displayDate: string; // e.g. "Nov 05, 2026"
  shortDate: string; // e.g. "Nov 05"
  checkInTime: string; // e.g. "10:25:41 AM"
  checkOutTime: string | null; // e.g. "06:00:00 PM" or null
  checkInTimestamp: number; // millisecond timestamp
  checkOutTimestamp: number | null;
  grossHours: string;
  netHours: string;
  status: "On-Time" | "Late Arrival" | "Half-Day" | "Absent" | "Holiday";
  workLocation?: "WFO" | "WFH" | "LOCATION_NOT_VERIFIED" | "LOCATION_UNAVAILABLE";
  latitude?: number | null;
  longitude?: number | null;
  locationAccuracy?: number | null;
  distanceFromOfficeMeters?: number | null;
  geofenceStatus?: "INSIDE" | "OUTSIDE" | "UNVERIFIED" | "UNAVAILABLE";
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
}

export interface EmployeeProfile {
  id?: string;
  name: string;
  email: string;
  position: string;
  department: string;
  employeeId: string;
  role?: string;
  avatar?: string;
}

const STORAGE_LOGS_PREFIX = "trivik_attendance_logs_";
const STORAGE_TODAY_PREFIX = "trivik_today_attendance_";

/**
 * Normalizes email address for consistent storage key indexing
 */
export function normalizeEmail(email: string | null | undefined): string {
  if (!email) return "default_employee@triviktech.internal";
  return email.trim().toLowerCase();
}

/**
 * Get current logged in user from localStorage
 */
export function getCurrentUser(): EmployeeProfile {
  if (typeof window === "undefined") {
    return {
      name: "Employee",
      email: "employee@triviktech.internal",
      position: "Software Engineer",
      department: "Software Engineering",
      employeeId: "",
      avatar: "",
    };
  }

  try {
    const raw = localStorage.getItem("attendflow_user");
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        name: parsed.name || "Employee",
        email: parsed.email || "employee@triviktech.internal",
        position: parsed.position || "Software Engineer",
        department: parsed.department || "Software Engineering",
        employeeId: parsed.employeeId || "",
        role: parsed.role || "EMPLOYEE",
        avatar: parsed.avatar || "",
      };
    }
  } catch (err) {
    console.error("Failed to read current user:", err);
  }

  return {
    name: "Employee",
    email: "employee@triviktech.internal",
    position: "Software Engineer",
    department: "Software Engineering",
    employeeId: "",
    avatar: "",
  };
}

/**
 * Set current logged in employee into localStorage and optional auth token
 */
export function setCurrentUser(user: EmployeeProfile, token?: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem("attendflow_user", JSON.stringify(user));
    if (token) {
      localStorage.setItem("trivik_auth_token", token);
    }
  } catch (err) {
    console.error("Failed to store current user:", err);
  }
}

/**
 * Fully terminates employee or admin session:
 * 1. Clears client authentication tokens, stored user, and session data.
 * 2. Sets a transient sign-out flag in sessionStorage to suppress auto-login redirection on the login page.
 * 3. Informs the server to destroy active session tokens, cookies, and active session files.
 * 4. Navigates cleanly to the login/sign-up portal.
 */
export async function performLogout(redirectTo = "/login?logged_out=true"): Promise<void> {
  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem("attendflow_user");
      localStorage.removeItem("trivik_auth_token");
      sessionStorage.clear();
      sessionStorage.setItem("trivik_just_signed_out", "true");
    } catch {}
  }

  try {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "include",
    });
  } catch {}

  if (typeof window !== "undefined") {
    window.location.replace(redirectTo);
  }
}

/**
 * Synchronize attendance records from the SQLite database to localStorage
 */
export async function syncDatabaseAttendance(email: string): Promise<AttendanceRecord[]> {
  if (typeof window === "undefined") return [];
  try {
    const token = localStorage.getItem("trivik_auth_token");
    const headers: HeadersInit = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const res = await fetch(`/api/attendance?email=${encodeURIComponent(email)}`, {
      headers,
      credentials: "include",
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.records) && data.records.length > 0) {
        saveEmployeeLogs(email, data.records);

        // Update today's record cache if present
        const now = new Date();
        const todayUtcIso = now.toISOString().split("T")[0];
        const todayLocalIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
        const todayRec = data.records.find((r: AttendanceRecord) => r.date === todayUtcIso || r.date === todayLocalIso);
        if (todayRec) {
          localStorage.setItem(
            `${STORAGE_TODAY_PREFIX}${normalizeEmail(email)}`,
            JSON.stringify({ ...todayRec, isCheckedIn: true })
          );
        }
        return data.records;
      }
    }
  } catch (err) {
    console.warn("Failed to sync database attendance records:", err);
  }
  return getEmployeeAttendanceLogs(email);
}

/**
 * Retrieve ONLY the attendance records belonging strictly to this employee
 */
export function getEmployeeAttendanceLogs(email: string): AttendanceRecord[] {
  if (typeof window === "undefined") return [];

  const key = `${STORAGE_LOGS_PREFIX}${normalizeEmail(email)}`;
  const raw = localStorage.getItem(key);
  if (!raw) return [];

  try {
    const logs = JSON.parse(raw);
    if (Array.isArray(logs)) {
      // Filter out any potential invalid entries and ensure they match this email
      return logs.filter(
        (log) => normalizeEmail(log.employeeEmail) === normalizeEmail(email)
      );
    }
  } catch (err) {
    console.error("Failed to parse attendance logs for user:", email, err);
  }

  return [];
}

/**
 * Save records array for an employee
 */
export function saveEmployeeLogs(email: string, logs: AttendanceRecord[]): void {
  if (typeof window === "undefined") return;
  const key = `${STORAGE_LOGS_PREFIX}${normalizeEmail(email)}`;
  localStorage.setItem(key, JSON.stringify(logs));
}

/**
 * Retrieve today's record for this employee (if marked)
 */
export function getEmployeeTodayRecord(email: string): AttendanceRecord | null {
  if (typeof window === "undefined") return null;

  const todayKey = new Date().toISOString().split("T")[0];
  const logs = getEmployeeAttendanceLogs(email);

  const found = logs.find((l) => l.date === todayKey);
  if (found) return found;

  // Check specific today prefix
  const scopedTodayKey = `${STORAGE_TODAY_PREFIX}${normalizeEmail(email)}`;
  const rawToday = localStorage.getItem(scopedTodayKey);
  if (rawToday) {
    try {
      const parsed = JSON.parse(rawToday);
      if (
        parsed.date === todayKey &&
        normalizeEmail(parsed.employeeEmail) === normalizeEmail(email)
      ) {
        return parsed;
      }
    } catch (e) {
      console.error(e);
    }
  }

  // Check legacy today storage with ownership validation
  const legacyToday = localStorage.getItem("trivik_today_attendance");
  if (legacyToday) {
    try {
      const parsed = JSON.parse(legacyToday);
      if (
        parsed.date === todayKey &&
        normalizeEmail(parsed.employeeEmail) === normalizeEmail(email)
      ) {
        return parsed;
      }
    } catch (e) {
      console.error(e);
    }
  }

  // Automatic Karnataka Government Holiday and Sunday detection
  if (isHolidayOrSunday(todayKey)) {
    const holidayInfo = getHolidayDetails(todayKey);
    const u = getCurrentUser();
    const now = new Date();
    return {
      id: `HOLIDAY-${todayKey}-${normalizeEmail(email)}`,
      date: todayKey,
      displayDate: now.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
      shortDate: now.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      checkInTime: "--:--",
      checkOutTime: "--:--",
      checkInTimestamp: 0,
      checkOutTimestamp: null,
      grossHours: "0h 00m",
      netHours: "0.0 hrs",
      status: "Holiday",
      workLocation: "LOCATION_NOT_VERIFIED",
      markedBy: "Karnataka Holiday Engine (Automatic)",
      employeeEmail: email,
      employeeName: u.name,
      employeeId: u.employeeId,
      auditRemarks: `${holidayInfo.name} • Official Karnataka Leave/Holiday (Attendance not required)`,
      token: `TRIVIK-HOLIDAY-${todayKey}`,
    };
  }

  return null;
}

/**
 * Calculates human duration string from milliseconds
 */
export function formatDurationFromMs(ms: number): string {
  if (ms <= 0) return "0h 01m";
  const totalMins = Math.floor(ms / 60000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return `${hours}h ${mins.toString().padStart(2, "0")}m`;
}

/**
 * Calculate dynamic live active duration for today's check-in
 */
export function calculateLiveActiveDuration(record: AttendanceRecord | null): string {
  if (!record || !record.checkInTimestamp || record.status === "Holiday") return "0h 00m";

  if (record.checkOutTimestamp) {
    const elapsed = record.checkOutTimestamp - record.checkInTimestamp;
    return formatDurationFromMs(elapsed);
  }

  const now = Date.now();
  const elapsed = Math.max(60000, now - record.checkInTimestamp);
  return formatDurationFromMs(elapsed);
}

/**
 * Record a check-in for this specific employee
 */
export function recordEmployeeCheckIn(
  email: string,
  userMeta: { name: string; employeeId: string },
  customTimeStr?: string,
  customTimestamp?: number,
  locationData?: {
    latitude?: number | null;
    longitude?: number | null;
    accuracy?: number | null;
    workLocation?: "WFO" | "WFH" | "LOCATION_NOT_VERIFIED" | "LOCATION_UNAVAILABLE";
    distanceFromOfficeMeters?: number | null;
    geofenceStatus?: "INSIDE" | "OUTSIDE" | "UNVERIFIED" | "UNAVAILABLE";
  }
): AttendanceRecord {
  const now = customTimestamp ? new Date(customTimestamp) : new Date();
  const timestamp = now.getTime();
  const todayKey = now.toISOString().split("T")[0];

  const exactTimeStr =
    customTimeStr ||
    now.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });

  const displayDateStr = now.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const shortDateStr = now.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });

  // Shift starts at 09:00 AM. 10m grace period up to 09:10 AM.
  const hours = now.getHours();
  const mins = now.getMinutes();
  const isLate = hours > 9 || (hours === 9 && mins > 10);
  const status: "On-Time" | "Late Arrival" = isLate ? "Late Arrival" : "On-Time";

  // Evaluate geofencing client-side if coordinates are provided and workLocation not pre-evaluated
  let evaluatedWorkLocation = locationData?.workLocation;
  let evaluatedGeofenceStatus = locationData?.geofenceStatus;
  let evaluatedDistance = locationData?.distanceFromOfficeMeters;

  if (!evaluatedWorkLocation) {
    if (locationData?.latitude != null && locationData?.longitude != null) {
      const geo = evaluateClientGeofence(locationData.latitude, locationData.longitude, locationData.accuracy);
      evaluatedWorkLocation = geo.workLocation;
      evaluatedGeofenceStatus = geo.geofenceStatus;
      evaluatedDistance = geo.distanceMeters;
    } else {
      evaluatedWorkLocation = "LOCATION_NOT_VERIFIED";
      evaluatedGeofenceStatus = "UNVERIFIED";
      evaluatedDistance = null;
    }
  }

  const workLocation = evaluatedWorkLocation || "LOCATION_NOT_VERIFIED";
  const geofenceStatus = evaluatedGeofenceStatus || (locationData?.latitude != null ? (workLocation === "WFO" ? "INSIDE" : "OUTSIDE") : "UNVERIFIED");

  const newRecord: AttendanceRecord = {
    id: `ATT-${timestamp}-${Math.floor(100 + Math.random() * 900)}`,
    date: todayKey,
    displayDate: displayDateStr,
    shortDate: shortDateStr,
    checkInTime: exactTimeStr,
    checkOutTime: null,
    checkInTimestamp: timestamp,
    checkOutTimestamp: null,
    grossHours: "In Progress",
    netHours: "In Progress",
    status: status,
    workLocation: workLocation,
    latitude: locationData?.latitude ?? null,
    longitude: locationData?.longitude ?? null,
    locationAccuracy: locationData?.accuracy ?? null,
    distanceFromOfficeMeters: evaluatedDistance ?? null,
    geofenceStatus: geofenceStatus,
    officeAddress: "602, Block C, 6th Floor, Brigade Rubix, HMT Main Road, Bengaluru – 560 013, India",
    officeLatitude: 13.03754,
    officeLongitude: 77.53582,
    geofenceRadiusMeters: 200.0,
    markedBy: "TRIVIK AI Agent",
    employeeEmail: normalizeEmail(email),
    employeeName: userMeta.name,
    employeeId: userMeta.employeeId,
    auditRemarks: isLate
      ? `Late Arrival (past 09:10 AM grace window) • ${workLocation === "WFO" ? "Work From Office (Brigade Rubix)" : workLocation === "WFH" ? "Work From Home" : "Location Not Verified"}`
      : `On-Time Arrival (within shift grace) • ${workLocation === "WFO" ? "Work From Office (Brigade Rubix)" : workLocation === "WFH" ? "Work From Home" : "Location Not Verified"}`,
    token: `TRIVIK-AUTH-${Math.floor(100000 + Math.random() * 900000)}`,
  };

  // Update employee-isolated logs
  const logs = getEmployeeAttendanceLogs(email);
  const existingIndex = logs.findIndex((l) => l.date === todayKey);
  if (existingIndex >= 0) {
    logs[existingIndex] = newRecord;
  } else {
    logs.unshift(newRecord);
  }
  saveEmployeeLogs(email, logs);

  // Update today's cache
  if (typeof window !== "undefined") {
    const todayCache = {
      ...newRecord,
      isCheckedIn: true,
    };
    localStorage.setItem(
      `${STORAGE_TODAY_PREFIX}${normalizeEmail(email)}`,
      JSON.stringify(todayCache)
    );
    // Legacy support with email bound
    localStorage.setItem("trivik_today_attendance", JSON.stringify(todayCache));

    // Asynchronously synchronize with backend API
    const token = localStorage.getItem("trivik_auth_token");
    const headers: HeadersInit = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;

    fetch("/api/attendance", {
      method: "POST",
      headers,
      credentials: "include",
      body: JSON.stringify({
        action: "CHECK_IN",
        latitude: locationData?.latitude ?? null,
        longitude: locationData?.longitude ?? null,
        accuracy: locationData?.accuracy ?? null,
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.record) {
          const serverRec = data.record;
          const updatedRecord = { ...newRecord, ...serverRec, isCheckedIn: true };
          localStorage.setItem(
            `${STORAGE_TODAY_PREFIX}${normalizeEmail(email)}`,
            JSON.stringify(updatedRecord)
          );
          localStorage.setItem("trivik_today_attendance", JSON.stringify(updatedRecord));
          const currentLogs = getEmployeeAttendanceLogs(email);
          const idx = currentLogs.findIndex((l) => l.date === todayKey);
          if (idx >= 0) {
            currentLogs[idx] = updatedRecord;
            saveEmployeeLogs(email, currentLogs);
          }
        }
      })
      .catch((e) => console.warn("Background API check-in sync failed:", e));
  }

  return newRecord;
}

/**
 * Record a check-out for this specific employee
 */
export function recordEmployeeCheckOut(
  email: string,
  customTimeStr?: string,
  customTimestamp?: number
): AttendanceRecord | null {
  const now = customTimestamp ? new Date(customTimestamp) : new Date();
  const timestamp = now.getTime();
  const todayKey = now.toISOString().split("T")[0];

  const exactTimeStr =
    customTimeStr ||
    now.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });

  const logs = getEmployeeAttendanceLogs(email);
  const recordIndex = logs.findIndex((l) => l.date === todayKey);
  if (recordIndex < 0) return null;

  const record = logs[recordIndex];
  record.checkOutTime = exactTimeStr;
  record.checkOutTimestamp = timestamp;

  const durationMs = timestamp - record.checkInTimestamp;
  const durationFormatted = formatDurationFromMs(durationMs);
  const totalHoursFloat = durationMs / 3600000;

  // Deduct 1 hr lunch if shift >= 5.0 hrs
  const netHoursFloat = totalHoursFloat >= 5 ? Math.max(0, totalHoursFloat - 1) : totalHoursFloat;

  record.grossHours = durationFormatted;
  record.netHours = `${netHoursFloat.toFixed(1)} hrs`;
  record.auditRemarks = `Shift Completed. Gross: ${durationFormatted}, Lunch: ${totalHoursFloat >= 5 ? "1.0 hr deducted" : "None"}.`;

  logs[recordIndex] = record;
  saveEmployeeLogs(email, logs);

  if (typeof window !== "undefined") {
    const todayCache = {
      ...record,
      isCheckedIn: true,
    };
    localStorage.setItem(
      `${STORAGE_TODAY_PREFIX}${normalizeEmail(email)}`,
      JSON.stringify(todayCache)
    );
    localStorage.setItem("trivik_today_attendance", JSON.stringify(todayCache));

    // Asynchronously synchronize checkout with backend API
    const token = localStorage.getItem("trivik_auth_token");
    const headers: HeadersInit = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;

    fetch("/api/attendance", {
      method: "POST",
      headers,
      credentials: "include",
      body: JSON.stringify({ action: "CHECK_OUT" }),
    }).catch((e) => console.warn("Background API check-out sync failed:", e));
  }

  return record;
}

/**
 * Record a Half-Day logout for this specific employee
 */
export function recordEmployeeHalfDayLogout(
  email: string,
  customTimeStr?: string,
  customTimestamp?: number
): AttendanceRecord | null {
  const now = customTimestamp ? new Date(customTimestamp) : new Date();
  const timestamp = now.getTime();
  const todayKey = now.toISOString().split("T")[0];

  const exactTimeStr =
    customTimeStr ||
    now.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });

  const logs = getEmployeeAttendanceLogs(email);
  const recordIndex = logs.findIndex((l) => l.date === todayKey);
  if (recordIndex < 0) return null;

  const record = logs[recordIndex];
  record.checkOutTime = exactTimeStr;
  record.checkOutTimestamp = timestamp;

  const durationMs = Math.max(60000, timestamp - record.checkInTimestamp);
  const durationFormatted = formatDurationFromMs(durationMs);
  const totalHoursFloat = durationMs / 3600000;
  const netHoursFloat = totalHoursFloat >= 5 ? Math.max(0, totalHoursFloat - 1) : totalHoursFloat;

  record.grossHours = durationFormatted;
  record.netHours = `${netHoursFloat.toFixed(1)} hrs`;
  record.status = "Half-Day";
  record.auditRemarks = `Half-Day Leave via AI Assistant • Clocked out at ${exactTimeStr}. Duration: ${durationFormatted} (Net: ${record.netHours}).`;

  logs[recordIndex] = record;
  saveEmployeeLogs(email, logs);

  if (typeof window !== "undefined") {
    const todayCache = {
      ...record,
      isCheckedIn: true,
    };
    localStorage.setItem(
      `${STORAGE_TODAY_PREFIX}${normalizeEmail(email)}`,
      JSON.stringify(todayCache)
    );
    localStorage.setItem("trivik_today_attendance", JSON.stringify(todayCache));
    localStorage.setItem(`trivik_half_day_logged_out_${todayKey}_${normalizeEmail(email)}`, "true");

    // Asynchronously synchronize half-day with backend API
    const token = localStorage.getItem("trivik_auth_token");
    const headers: HeadersInit = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;

    fetch("/api/attendance", {
      method: "POST",
      headers,
      credentials: "include",
      body: JSON.stringify({ action: "HALF_DAY_LOGOUT" }),
    }).catch((e) => console.warn("Background API half-day sync failed:", e));
  }

  return record;
}

/**
 * Calculate dynamic stats strictly for the requested employee
 */
export function calculateEmployeeAttendanceStats(email: string) {
  const logs = getEmployeeAttendanceLogs(email);
  const todayRecord = getEmployeeTodayRecord(email);

  const workedLogs = logs.filter((l) => l.status !== "Holiday");
  const totalDaysPresent = workedLogs.length;
  const lateRecords = workedLogs.filter((l) => l.status === "Late Arrival");
  const lateCount = lateRecords.length;

  let punctualityScore = "100%";
  if (totalDaysPresent > 0) {
    const onTimeCount = totalDaysPresent - lateCount;
    const pct = Math.round((onTimeCount / totalDaysPresent) * 100);
    punctualityScore = `${pct}%`;
  }

  // Subtext for late arrivals
  let lateSubtext = "0 late records";
  if (lateCount === 1) {
    const lateOne = lateRecords[0];
    lateSubtext = lateOne.date === new Date().toISOString().split("T")[0]
      ? `Today (${lateOne.checkInTime})`
      : `${lateOne.shortDate} (${lateOne.checkInTime})`;
  } else if (lateCount > 1) {
    lateSubtext = `Latest: ${lateRecords[0].shortDate}`;
  }

  const liveActiveDuration = calculateLiveActiveDuration(todayRecord);
  const isHoliday = todayRecord?.status === "Holiday";

  return {
    logs,
    todayRecord,
    isCheckedIn: !isHoliday && !!todayRecord,
    isHoliday,
    checkInTime: todayRecord?.checkInTime || null,
    checkOutTime: todayRecord?.checkOutTime || null,
    todayStatus: todayRecord
      ? todayRecord.status === "Holiday"
        ? ("HOLIDAY" as const)
        : todayRecord.status === "Late Arrival"
        ? ("LATE" as const)
        : todayRecord.status === "Half-Day"
        ? ("HALF_DAY" as const)
        : ("ON_TIME" as const)
      : ("PENDING" as const),
    totalDaysPresent,
    lateCount,
    punctualityScore,
    lateSubtext,
    liveActiveDuration,
  };
}
