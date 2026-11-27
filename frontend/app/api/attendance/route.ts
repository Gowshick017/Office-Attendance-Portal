import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { getActiveSessionPaths } from "@/lib/server/paths";
import { getAuthUser } from "@/lib/server/auth";
import { isHolidayOrSunday, getHolidayDetails } from "@/lib/holidays";
import {
  getAttendanceForUser,
  getAllAttendance,
  saveAttendanceRecord,
  getSystemSettings,
  evaluateGeofence,
  AttendanceRecordServer,
} from "@/lib/server/db";
import {
  checkRateLimit,
  rateLimitExceededResponse,
  applySecurityHeaders,
  logAuditEvent,
} from "@/lib/server/security";

export const dynamic = "force-dynamic";

/**
 * Automatically synthesizes official Karnataka Government holidays and Sunday weekly offs
 * into the employee attendance log so that non-working days appear marked as Leave/Holiday.
 */
function injectAutomaticHolidays(
  existingRecords: AttendanceRecordServer[],
  employeeEmail: string,
  employeeName = "Employee",
  employeeId = "TT-7821"
): AttendanceRecordServer[] {
  const recordDates = new Set(existingRecords.map((r) => r.date));
  const holidaysToAdd: AttendanceRecordServer[] = [];

  const now = new Date();
  const cur = new Date(now);
  cur.setDate(cur.getDate() - 45); // Past 45 days window

  while (cur <= now) {
    const y = cur.getFullYear();
    const m = String(cur.getMonth() + 1).padStart(2, "0");
    const d = String(cur.getDate()).padStart(2, "0");
    const dateKey = `${y}-${m}-${d}`;

    if (!recordDates.has(dateKey) && isHolidayOrSunday(dateKey)) {
      const h = getHolidayDetails(dateKey);
      const displayDateStr = cur.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
      const shortDateStr = cur.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      holidaysToAdd.push({
        id: `HOLIDAY-${dateKey}-${employeeId || "EMP"}`,
        date: dateKey,
        displayDate: displayDateStr,
        shortDate: shortDateStr,
        checkInTime: "--:--",
        checkOutTime: "--:--",
        checkInTimestamp: cur.getTime(),
        checkOutTimestamp: null,
        grossHours: "0h 00m",
        netHours: "0.0 hrs",
        status: "Holiday" as any,
        workLocation: "LOCATION_NOT_VERIFIED",
        geofenceStatus: "INSIDE",
        markedBy: "Karnataka Holiday Engine (Automatic)",
        employeeEmail: employeeEmail.toLowerCase(),
        employeeName,
        employeeId,
        auditRemarks: `${h.name} • Official Leave/Holiday (Automatically marked)`,
        token: `TRIVIK-HOLIDAY-${dateKey}`,
      });
      recordDates.add(dateKey);
    }
    cur.setDate(cur.getDate() + 1);
  }

  return [...existingRecords, ...holidaysToAdd].sort((a, b) => b.date.localeCompare(a.date));
}

// GET: Retrieve attendance strictly for authenticated employee or admin view
export async function GET(req: NextRequest) {
  try {
    const auth = getAuthUser(req);
    const url = new URL(req.url);
    const requestedEmail = url.searchParams.get("email");
    const viewAll = url.searchParams.get("all") === "true";
    const dateFilter = url.searchParams.get("date") || undefined;
    const deptFilter = url.searchParams.get("department") || undefined;
    const statusFilter = url.searchParams.get("status") || undefined;
    const locationFilter = url.searchParams.get("workLocation") || undefined;

    // Admin requesting full workforce roster
    if (viewAll && auth && auth.role === "ADMIN") {
      const allRecords = getAllAttendance({
        date: dateFilter,
        department: deptFilter,
        status: statusFilter,
        workLocation: locationFilter,
      });
      return applySecurityHeaders(
        NextResponse.json({ success: true, count: allRecords.length, records: allRecords })
      );
    }

    // Target email resolution (employees can only view their own records)
    const targetEmail = auth ? (auth.role === "ADMIN" ? requestedEmail || auth.email : auth.email) : requestedEmail;

    if (!targetEmail) {
      return applySecurityHeaders(
        NextResponse.json({ error: "Unauthorized session or missing employee email." }, { status: 401 })
      );
    }

    const userRecords = getAttendanceForUser(targetEmail);
    const enrichedRecords = injectAutomaticHolidays(
      userRecords,
      targetEmail,
      auth?.name || "Employee",
      auth?.employeeId || "TT-7821"
    );
    return applySecurityHeaders(
      NextResponse.json({ success: true, count: enrichedRecords.length, records: enrichedRecords })
    );
  } catch (err: any) {
    return applySecurityHeaders(
      NextResponse.json({ error: "Failed to fetch attendance records.", details: err?.message }, { status: 500 })
    );
  }
}

// POST: Record check-in or check-out strictly for authenticated employee
export async function POST(req: NextRequest) {
  // Rate limiting on attendance actions
  const rateLimit = checkRateLimit(req, 30, 60 * 1000);
  if (!rateLimit.allowed) {
    return rateLimitExceededResponse(rateLimit.resetInSeconds);
  }

  try {
    const auth = getAuthUser(req);
    if (!auth) {
      return applySecurityHeaders(
        NextResponse.json({ error: "Unauthorized session. Please log in." }, { status: 401 })
      );
    }

    const body = await req.json();
    const action = (body.action || "").toUpperCase().replace("-", "_"); // "CHECK_IN" or "CHECK_OUT"

    const now = new Date();
    const todayKey = now.toISOString().split("T")[0];
    const timestamp = now.getTime();

    const exactTimeStr = now.toLocaleTimeString("en-US", {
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

    // Read dynamic policy thresholds from SQLite system_config
    const policy = getSystemSettings();
    const [startHourStr, startMinStr] = (policy.startTime || "09:00").split(":");
    const shiftStartHour = parseInt(startHourStr, 10) || 9;
    const shiftStartMin = parseInt(startMinStr, 10) || 0;
    const graceMinutes = parseInt(policy.gracePeriod || "10", 10) || 10;
    const lunchDeductionHours = parseFloat(policy.lunchDeduction || "1.0") || 1.0;

    const userRecords = getAttendanceForUser(auth.email);
    const existingToday = userRecords.find((r) => r.date === todayKey);

    if (action === "CHECK_IN") {
      if (existingToday) {
        return applySecurityHeaders(
          NextResponse.json(
            {
              error: `Attendance is already marked today at ${existingToday.checkInTime}.`,
              record: existingToday,
            },
            { status: 400 }
          )
        );
      }

      // Late arrival calculation based on database policy
      const currentHours = now.getHours();
      const currentMins = now.getMinutes();
      const totalMinutesFromMidnight = currentHours * 60 + currentMins;
      const shiftGraceMinutesFromMidnight = shiftStartHour * 60 + shiftStartMin + graceMinutes;

      const isLate = totalMinutesFromMidnight > shiftGraceMinutesFromMidnight;
      const status: AttendanceRecordServer["status"] = isLate ? "Late Arrival" : "On-Time";

      // Backend Geofencing Evaluation against official Brigade Rubix location
      const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip");
      const geofence = evaluateGeofence(body.latitude, body.longitude, body.accuracy, clientIp);

      const newRecord: AttendanceRecordServer = {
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
        workLocation: geofence.workLocation,
        latitude: typeof body.latitude === "number" ? body.latitude : null,
        longitude: typeof body.longitude === "number" ? body.longitude : null,
        locationAccuracy: typeof body.accuracy === "number" ? body.accuracy : null,
        distanceFromOfficeMeters: geofence.distanceMeters,
        geofenceStatus: geofence.geofenceStatus,
        officeAddress: geofence.officeAddress,
        officeLatitude: geofence.officeLatitude,
        officeLongitude: geofence.officeLongitude,
        geofenceRadiusMeters: geofence.geofenceRadiusMeters,
        markedBy: "TRIVIK Attendance Web Gateway",
        employeeEmail: auth.email.toLowerCase(),
        employeeName: auth.name,
        employeeId: auth.employeeId,
        auditRemarks: `${isHolidayOrSunday(todayKey) ? `[Holiday/Sunday Shift: ${getHolidayDetails(todayKey).name}] ` : ""}${
          isLate
            ? `Late Arrival (arrived at ${exactTimeStr}) • Location: ${geofence.workLocationLabel} (${geofence.remarks})`
            : `On-Time Arrival (within scheduled grace period) • Location: ${geofence.workLocationLabel} (${geofence.remarks})`
        }`,
        token: `TRIVIK-AUTH-${Math.floor(100000 + Math.random() * 900000)}`,
      };

      saveAttendanceRecord(newRecord);

      logAuditEvent({
        userId: auth.id,
        eventType: "CHECK_IN",
        severity: isLate ? "WARN" : "INFO",
        details: `Check-in recorded: ${auth.name} at ${exactTimeStr} (${status}) • Location: ${geofence.workLocationLabel}`,
        ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      });

      return applySecurityHeaders(
        NextResponse.json({
          success: true,
          record: newRecord,
          geofencing: {
            workLocation: geofence.workLocation,
            workLocationLabel: geofence.workLocationLabel,
            geofenceStatus: geofence.geofenceStatus,
            distanceMeters: geofence.distanceMeters,
            officeAddress: geofence.officeAddress,
            officeLatitude: geofence.officeLatitude,
            officeLongitude: geofence.officeLongitude,
            geofenceRadiusMeters: geofence.geofenceRadiusMeters,
            isInside: geofence.isInsideGeofence,
            remarks: geofence.remarks,
          },
        }, { status: 201 })
      );
    }

    if (action === "CHECK_OUT") {
      if (!existingToday) {
        return applySecurityHeaders(
          NextResponse.json(
            { error: "You must check in first before checking out." },
            { status: 400 }
          )
        );
      }

      if (existingToday.checkOutTime) {
        return applySecurityHeaders(
          NextResponse.json(
            {
              error: `Check-out was already recorded today at ${existingToday.checkOutTime}.`,
              record: existingToday,
            },
            { status: 400 }
          )
        );
      }

      const elapsedMs = timestamp - existingToday.checkInTimestamp;
      const totalMins = Math.floor(elapsedMs / 60000);
      const grossHoursStr = `${Math.floor(totalMins / 60)}h ${(totalMins % 60).toString().padStart(2, "0")}m`;
      const grossHoursFloat = elapsedMs / 3600000;
      const netHoursFloat = grossHoursFloat >= 5 ? Math.max(0, grossHoursFloat - lunchDeductionHours) : grossHoursFloat;

      existingToday.checkOutTime = exactTimeStr;
      existingToday.checkOutTimestamp = timestamp;
      existingToday.grossHours = grossHoursStr;
      existingToday.netHours = `${netHoursFloat.toFixed(1)} hrs`;
      existingToday.auditRemarks = `Shift Completed. Gross: ${grossHoursStr}, Lunch: ${grossHoursFloat >= 5 ? `${lunchDeductionHours}h deducted` : "None"}.`;

      saveAttendanceRecord(existingToday);

      logAuditEvent({
        userId: auth.id,
        eventType: "CHECK_OUT",
        severity: "INFO",
        details: `Check-out recorded: ${auth.name} at ${exactTimeStr} (Net: ${existingToday.netHours})`,
        ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      });

      return applySecurityHeaders(
        NextResponse.json({ success: true, record: existingToday })
      );
    }

    if (action === "HALF_DAY_LOGOUT" || action === "HALF_DAY") {
      if (!existingToday) {
        return applySecurityHeaders(
          NextResponse.json(
            { error: "You must check in first before recording half-day logout." },
            { status: 400 }
          )
        );
      }

      if (existingToday.checkOutTime) {
        return applySecurityHeaders(
          NextResponse.json(
            {
              error: existingToday.status === "Half-Day"
                ? `Half-Day logout was already recorded today at ${existingToday.checkOutTime}.`
                : `Check-out was already recorded today at ${existingToday.checkOutTime}.`,
              record: existingToday,
            },
            { status: 400 }
          )
        );
      }

      const elapsedMs = Math.max(60000, timestamp - existingToday.checkInTimestamp);
      const totalMins = Math.floor(elapsedMs / 60000);
      const grossHoursStr = `${Math.floor(totalMins / 60)}h ${(totalMins % 60).toString().padStart(2, "0")}m`;
      const grossHoursFloat = elapsedMs / 3600000;
      const netHoursFloat = grossHoursFloat >= 5 ? Math.max(0, grossHoursFloat - lunchDeductionHours) : grossHoursFloat;

      existingToday.checkOutTime = exactTimeStr;
      existingToday.checkOutTimestamp = timestamp;
      existingToday.grossHours = grossHoursStr;
      existingToday.netHours = `${netHoursFloat.toFixed(1)} hrs`;
      existingToday.status = "Half-Day";
      existingToday.auditRemarks = `Half-Day Leave via Attendance API • Clocked out at ${exactTimeStr}. Duration: ${grossHoursStr} (Net: ${existingToday.netHours}). Session Terminated.`;

      saveAttendanceRecord(existingToday);

      // Invalidate active session files
      for (const sp of getActiveSessionPaths()) {
        try {
          fs.mkdirSync(path.dirname(sp), { recursive: true });
          fs.writeFileSync(
            sp,
            JSON.stringify(
              {
                authenticated: false,
                halfDay: true,
                employeeEmail: auth.email.toLowerCase(),
                loggedOutAt: Date.now(),
              },
              null,
              2
            ),
            "utf8"
          );
        } catch {}
      }

      logAuditEvent({
        userId: auth.id,
        eventType: "HALF_DAY_LOGOUT",
        severity: "INFO",
        details: `Half-Day check-out recorded: ${auth.name} at ${exactTimeStr} (Gross: ${grossHoursStr}, Net: ${existingToday.netHours})`,
        ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      });

      return applySecurityHeaders(
        NextResponse.json({ success: true, record: existingToday })
      );
    }

    return applySecurityHeaders(
      NextResponse.json({ error: "Invalid action. Allowed actions: CHECK_IN, CHECK_OUT, HALF_DAY_LOGOUT" }, { status: 400 })
    );
  } catch (err: any) {
    console.error("Attendance API Error:", err);
    return applySecurityHeaders(
      NextResponse.json({ error: "Internal server error occurred." }, { status: 500 })
    );
  }
}
