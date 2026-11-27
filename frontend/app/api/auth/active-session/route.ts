import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { verifyJWT, signJWT } from "@/lib/server/auth";
import {
  findUserByEmail,
  findUserById,
  getAllUsers,
  getAttendanceForUser,
  getSqliteDb,
  saveAttendanceRecord,
  AttendanceRecordServer,
} from "@/lib/server/db";
import { getActiveSessionPaths } from "@/lib/server/paths";

export const dynamic = "force-dynamic";

/**
 * GET /api/auth/active-session
 * Resolves the currently active employee on this laptop:
 * 1. Checks query parameters (e.g. ?emp=TT-7821 from laptop startup).
 * 2. Checks active_session.json and today's attendance record in SQLite attendflow.db.
 *    If biometric attendance was marked today by an employee, that employee is authoritative
 *    and overrides any stale session cookie of another employee.
 * 3. Checks existing JWT session in cookies or Authorization header.
 * 4. Strictly isolates attendance records so an employee never adopts or views another's record.
 * 5. Signs a fresh session token, sets the session cookie, and returns the employee profile.
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const requestedEmp = searchParams.get("emp") || searchParams.get("employeeId") || searchParams.get("email");

    // 1. Check existing session token from Bearer header or cookie
    let token = "";
    const authHeader = req.headers.get("authorization");
    const cookieToken = req.cookies.get("trivik_session")?.value;

    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7);
    } else if (cookieToken) {
      token = cookieToken;
    }

    let authUser: any = null;
    if (token) {
      authUser = verifyJWT(token);
    }

    const now = new Date();
    const todayUtcIso = now.toISOString().split("T")[0];
    const todayLocalIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

    let sessionAttendanceRecord: any = null;
    let halfDayBlockedData: any = null;
    let activeSessionUser: any = null;
    let activeSessionSource: string | null = null;
    let activeSessionMarkedAt: number | null = null;

    // 2. Inspect active_session.json across candidate paths
    const sessionPaths = getActiveSessionPaths();
    for (const sp of sessionPaths) {
      if (fs.existsSync(sp)) {
        try {
          const data = JSON.parse(fs.readFileSync(sp, "utf8"));
          if (data.authenticated === false) {
            if (data.halfDay === true || data.logoutReason === "half_day_leave") {
              halfDayBlockedData = data;
            }
            continue; // Session was explicitly terminated via Sign Out or Half-Day Logout
          }
          const recordDate = data.attendance?.date;
          // Check if marked today (local or UTC) or within last 24 hours
          const isToday =
            recordDate === todayUtcIso ||
            recordDate === todayLocalIso ||
            (data.markedAt && Date.now() - Number(data.markedAt) < 24 * 60 * 60 * 1000);

          if (isToday) {
            if (data.attendance) {
              sessionAttendanceRecord = data.attendance;
            }
            if (data.user) {
              activeSessionUser = data.user;
            }
            if (data.source) {
              activeSessionSource = data.source;
            }
            if (data.markedAt) {
              activeSessionMarkedAt = Number(data.markedAt);
            }
            break;
          }
        } catch {}
      }
    }

    // 2.5. If active_session.json was missing attendance, inspect daily completion markers in database folder
    if (!sessionAttendanceRecord && !halfDayBlockedData) {
      const markerPaths = [
        path.resolve(process.cwd(), "..", "backend", "database", `.attendance_completed_${todayLocalIso}.json`),
        path.resolve(process.cwd(), "..", "backend", "database", `.attendance_completed_${todayUtcIso}.json`),
        path.resolve(process.cwd(), "backend", "database", `.attendance_completed_${todayLocalIso}.json`),
        path.resolve(process.cwd(), "backend", "database", `.attendance_completed_${todayUtcIso}.json`),
      ];
      for (const mp of markerPaths) {
        if (fs.existsSync(mp)) {
          try {
            const mData = JSON.parse(fs.readFileSync(mp, "utf8"));
            if (mData && (mData.date === todayLocalIso || mData.date === todayUtcIso)) {
              if (mData.status === "Half-Day" && mData.checkOutTime) {
                halfDayBlockedData = { user: { email: mData.employeeEmail }, attendance: mData };
                continue;
              }
              sessionAttendanceRecord = mData;
              break;
            }
          } catch {}
        }
      }
    }

    // 2.6. Query today's attendance records in authoritative database
    let todayDbRow: any = null;
    try {
      const sqliteDb = getSqliteDb();
      if (sqliteDb) {
        todayDbRow = sqliteDb.prepare(
          "SELECT * FROM attendance_records WHERE date = ? OR date = ? ORDER BY check_in_timestamp DESC LIMIT 1"
        ).get(todayLocalIso, todayUtcIso);

        if (todayDbRow && !sessionAttendanceRecord) {
          if (todayDbRow.status === "Half-Day" && todayDbRow.check_out_time) {
            halfDayBlockedData = {
              user: { email: todayDbRow.employee_email, name: todayDbRow.employee_name, employeeId: todayDbRow.employee_id },
              attendance: {
                status: todayDbRow.status,
                checkOutTime: todayDbRow.check_out_time,
                grossHours: todayDbRow.gross_hours,
                netHours: todayDbRow.net_hours
              }
            };
          } else {
            sessionAttendanceRecord = {
              id: todayDbRow.id,
              date: todayDbRow.date,
              displayDate: todayDbRow.display_date,
              shortDate: todayDbRow.short_date,
              checkInTime: todayDbRow.check_in_time,
              checkOutTime: todayDbRow.check_out_time,
              checkInTimestamp: todayDbRow.check_in_timestamp,
              checkOutTimestamp: todayDbRow.check_out_timestamp,
              grossHours: todayDbRow.gross_hours,
              netHours: todayDbRow.net_hours,
              status: todayDbRow.status,
              workLocation: todayDbRow.work_location,
              latitude: todayDbRow.latitude,
              longitude: todayDbRow.longitude,
              locationAccuracy: todayDbRow.location_accuracy,
              distanceFromOfficeMeters: todayDbRow.distance_from_office_meters,
              geofenceStatus: todayDbRow.geofence_status,
              officeAddress: todayDbRow.office_address,
              officeLatitude: todayDbRow.office_latitude,
              officeLongitude: todayDbRow.office_longitude,
              geofenceRadiusMeters: todayDbRow.geofence_radius_meters,
              markedBy: todayDbRow.marked_by,
              employeeEmail: todayDbRow.employee_email,
              employeeName: todayDbRow.employee_name,
              employeeId: todayDbRow.employee_id,
              auditRemarks: todayDbRow.audit_remarks,
              token: todayDbRow.verification_token
            };
          }
        }
      }
    } catch {}

    // 2.7. Determine the employee who actually marked attendance today
    let todayAttendanceEmployee: any = null;
    if (sessionAttendanceRecord) {
      const email = sessionAttendanceRecord.employeeEmail || sessionAttendanceRecord.email;
      const empId = sessionAttendanceRecord.employeeId;
      if (email) todayAttendanceEmployee = findUserByEmail(email);
      if (!todayAttendanceEmployee && empId) todayAttendanceEmployee = findUserById(empId);
      if (!todayAttendanceEmployee) {
        sessionAttendanceRecord = null;
      }
    } 
    if (!todayAttendanceEmployee && todayDbRow) {
      if (todayDbRow.employee_email) todayAttendanceEmployee = findUserByEmail(todayDbRow.employee_email);
      if (!todayAttendanceEmployee && todayDbRow.employee_id) todayAttendanceEmployee = findUserById(todayDbRow.employee_id);
      if (todayAttendanceEmployee && !sessionAttendanceRecord) {
        sessionAttendanceRecord = {
          id: todayDbRow.id,
          date: todayDbRow.date,
          displayDate: todayDbRow.display_date,
          shortDate: todayDbRow.short_date,
          checkInTime: todayDbRow.check_in_time,
          checkOutTime: todayDbRow.check_out_time,
          checkInTimestamp: todayDbRow.check_in_timestamp,
          checkOutTimestamp: todayDbRow.check_out_timestamp,
          grossHours: todayDbRow.gross_hours,
          netHours: todayDbRow.net_hours,
          status: todayDbRow.status,
          workLocation: todayDbRow.work_location,
          latitude: todayDbRow.latitude,
          longitude: todayDbRow.longitude,
          locationAccuracy: todayDbRow.location_accuracy,
          distanceFromOfficeMeters: todayDbRow.distance_from_office_meters,
          geofenceStatus: todayDbRow.geofence_status,
          officeAddress: todayDbRow.office_address,
          officeLatitude: todayDbRow.office_latitude,
          officeLongitude: todayDbRow.office_longitude,
          geofenceRadiusMeters: todayDbRow.geofence_radius_meters,
          markedBy: todayDbRow.marked_by,
          employeeEmail: todayDbRow.employee_email,
          employeeName: todayDbRow.employee_name,
          employeeId: todayDbRow.employee_id,
          auditRemarks: todayDbRow.audit_remarks,
          token: todayDbRow.verification_token
        };
      }
    }

    // 2.8. Resolve active employee with strict priority:
    let employee: any = null;

    // A. Explicit query param (e.g., ?emp=TT-7821 from laptop startup browser launch)
    if (requestedEmp) {
      employee = findUserById(requestedEmp) || findUserByEmail(requestedEmp);
    }

    // B. If today's biometric attendance was marked, the employee who checked in takes precedence
    // over stale session cookies belonging to another employee!
    if (!employee && todayAttendanceEmployee) {
      // Check if authUser was an explicit web login AFTER this biometric attendance record
      const isAuthUserSame = authUser && (
        authUser.email?.toLowerCase() === todayAttendanceEmployee.email?.toLowerCase() ||
        authUser.employeeId?.toLowerCase() === todayAttendanceEmployee.employeeId?.toLowerCase()
      );

      const checkInTs =
        sessionAttendanceRecord?.checkInTimestamp ||
        (sessionAttendanceRecord?.id?.startsWith("rec_")
          ? Number(sessionAttendanceRecord.id.split("_")[1])
          : null) ||
        (sessionAttendanceRecord?.id?.startsWith("ATT-")
          ? Number(sessionAttendanceRecord.id.split("-")[1])
          : null) ||
        (todayDbRow?.check_in_timestamp ? Number(todayDbRow.check_in_timestamp) : null) ||
        0;

      const wasExplicitWebLoginAfter =
        !isAuthUserSame &&
        authUser &&
        activeSessionSource === "web_login" &&
        activeSessionUser?.email?.toLowerCase() === authUser.email?.toLowerCase() &&
        (
          (activeSessionMarkedAt && checkInTs && activeSessionMarkedAt > checkInTs) ||
          (authUser.iat && checkInTs && authUser.iat * 1000 > checkInTs)
        );

      if (wasExplicitWebLoginAfter) {
        // A different employee explicitly logged in on the web after biometric attendance
        employee = findUserByEmail(authUser.email) || (authUser.employeeId ? findUserById(authUser.employeeId) : null);
      } else {
        // Biometric attendance on this machine identifies the active employee
        employee = todayAttendanceEmployee;
      }
    }

    // C. Valid JWT session token (when no conflicting biometric check-in occurred today)
    if (!employee && authUser) {
      employee = findUserByEmail(authUser.email) || (authUser.employeeId ? findUserById(authUser.employeeId) : null);
    }

    // D. Active session file user (within 24 hours from web login)
    if (!employee && activeSessionUser && activeSessionSource === "web_login") {
      const email = activeSessionUser.email;
      const empId = activeSessionUser.employeeId;
      if (email) employee = findUserByEmail(email);
      if (!employee && empId) employee = findUserById(empId);
    }

    // 2.9. Attendance isolation:
    // Ensure sessionAttendanceRecord strictly belongs to THIS employee!
    // Never allow an employee to adopt another employee's attendance record!
    if (employee && sessionAttendanceRecord) {
      const recordBelongsToEmp =
        sessionAttendanceRecord.employeeEmail?.toLowerCase() === employee.email?.toLowerCase() ||
        sessionAttendanceRecord.employeeId?.toLowerCase() === employee.employeeId?.toLowerCase();

      if (!recordBelongsToEmp) {
        sessionAttendanceRecord = null;
      }
    }

    // Re-synchronize active_session.json with the verified employee and isolated record
    if (employee) {
      try {
        const sessionPayload = {
          user: {
            id: employee.id,
            name: employee.name,
            email: employee.email,
            employeeId: employee.employeeId,
            position: employee.position,
            department: employee.department,
            role: employee.role,
            avatar: employee.avatar
          },
          attendance: sessionAttendanceRecord,
          markedAt: Date.now(),
          source: activeSessionSource || (sessionAttendanceRecord ? "laptop_startup" : "active_session_sync")
        };
        for (const sp of sessionPaths) {
          try {
            fs.mkdirSync(path.dirname(sp), { recursive: true });
            fs.writeFileSync(sp, JSON.stringify(sessionPayload, null, 2), "utf8");
          } catch {}
        }
      } catch {}
    }

    // 3. Strict authentication boundary:
    if (!employee) {
      if (halfDayBlockedData) {
        const response = NextResponse.json({
          authenticated: false,
          halfDayBlocked: true,
          message: "You have taken half-day leave today. Access is restricted for the remainder of the working day. You can log in again on the next working day.",
          user: halfDayBlockedData.user || null,
          attendance: halfDayBlockedData.attendance || null,
        });
        response.cookies.set("trivik_session", "", {
          httpOnly: true,
          path: "/",
          maxAge: 0,
        });
        return response;
      }
      return NextResponse.json({
        authenticated: false,
        message: "No active session detected for today. Please log in.",
      });
    }

    // Fetch employee's attendance records from database
    let records = getAttendanceForUser(employee.email);
    let todayRecord: AttendanceRecordServer | null =
      records.find((r) => r.date === todayUtcIso || r.date === todayLocalIso) || null;

    // If database didn't have today's record yet but sessionAttendanceRecord has it for THIS employee:
    if (!todayRecord && sessionAttendanceRecord) {
      const isMatch =
        sessionAttendanceRecord.employeeEmail?.toLowerCase() === employee.email.toLowerCase() ||
        sessionAttendanceRecord.employeeId?.toLowerCase() === employee.employeeId.toLowerCase();

      if (isMatch) {
        todayRecord = sessionAttendanceRecord;
        try {
          saveAttendanceRecord(sessionAttendanceRecord);
        } catch {}
        if (!records.some((r) => r.id === sessionAttendanceRecord.id)) {
          records = [sessionAttendanceRecord, ...records];
        }
      }
    }

    // 3.5. Enforce Next-Day Login Restriction for Half-Day Leave
    if (todayRecord && todayRecord.status === "Half-Day" && todayRecord.checkOutTime) {
      const response = NextResponse.json({
        authenticated: false,
        halfDayBlocked: true,
        message: `Your Half-Day attendance has already been recorded today (left at ${todayRecord.checkOutTime}). Per company policy, re-login is closed for the remainder of today. You can log in again on the next working day.`,
        employee: {
          id: employee.id,
          name: employee.name,
          email: employee.email,
          employeeId: employee.employeeId,
        },
        todayRecord,
      });
      response.cookies.set("trivik_session", "", {
        httpOnly: true,
        path: "/",
        maxAge: 0,
      });
      return response;
    }

    // Issue JWT session token matching the resolved employee
    const jwtToken = signJWT({
      sub: employee.employeeId || employee.id,
      email: employee.email,
      name: employee.name,
      role: employee.role,
      position: employee.position,
      department: employee.department,
      employeeId: employee.employeeId,
    });

    const safeEmployee = {
      id: employee.id,
      name: employee.name,
      email: employee.email,
      employeeId: employee.employeeId,
      position: employee.position,
      department: employee.department,
      role: employee.role,
      avatar: employee.avatar,
    };

    const response = NextResponse.json({
      authenticated: true,
      employee: safeEmployee,
      user: safeEmployee,
      token: jwtToken,
      todayRecord,
      attendance: todayRecord,
      records,
      isMarkedPresent: !!todayRecord,
    });

    // Set secure authentication cookie
    response.cookies.set("trivik_session", jwtToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });

    return response;
  } catch (err: any) {
    console.error("Active session resolution failed:", err);
    return NextResponse.json(
      { authenticated: false, error: err?.message || "Session resolution failed" },
      { status: 500 }
    );
  }
}
