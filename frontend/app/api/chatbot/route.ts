import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { getAuthUser, clearAuthCookie } from "@/lib/server/auth";
import { getHolidayDetails, getUpcomingKarnatakaHolidays, isHolidayOrSunday } from "@/lib/holidays";
import {
  getAttendanceForUser,
  saveAttendanceRecord,
  getLeaveBalances,
  createLeaveRequest,
  getSystemSettings,
  evaluateGeofence,
  AttendanceRecordServer,
} from "@/lib/server/db";
import { getActiveSessionPaths } from "@/lib/server/paths";
import {
  checkRateLimit,
  rateLimitExceededResponse,
  applySecurityHeaders,
  sanitizeText,
  logAuditEvent,
} from "@/lib/server/security";

export const dynamic = "force-dynamic";

/**
 * Classifies employee natural language prompts regarding early leaving / half-day logout.
 * Returns:
 * - "DEFINITE": Clear, explicit request to leave now, go home, take half-day, or confirmation.
 * - "AMBIGUOUS": Uncertain question, hypothetical, or vague leaving remark that requires user confirmation.
 * - "NONE": Not related to half-day or early leaving.
 */
function classifyHalfDayIntent(rawPrompt: string): "DEFINITE" | "AMBIGUOUS" | "NONE" {
  const p = rawPrompt.toLowerCase().trim();

  // 1. Explicit user confirmations after ambiguous prompt
  if (
    p.includes("yes, confirm half-day") ||
    p.includes("yes confirm half-day") ||
    p.includes("yes, confirm half day") ||
    p.includes("yes confirm half day") ||
    p.includes("confirm half-day logout") ||
    p.includes("confirm half day logout") ||
    p.includes("confirm half-day") ||
    p.includes("confirm half day") ||
    p.includes("yes i am leaving now") ||
    p.includes("yes, i am leaving now") ||
    p.includes("yes i'm leaving now") ||
    p.includes("yes, i'm leaving now") ||
    p.includes("yes i am going home") ||
    p.includes("yes, confirm logout") ||
    p.includes("yes confirm logout") ||
    p === "confirm logout" ||
    p === "confirm half day" ||
    p === "confirm half-day"
  ) {
    return "DEFINITE";
  }

  // 2. Check for Ambiguous / Inquiries / Questioning / Non-immediate phrases
  const isQuestionOrHypothetical =
    p.startsWith("can i ") ||
    p.startsWith("can we ") ||
    p.startsWith("may i ") ||
    p.startsWith("should i ") ||
    p.startsWith("could i ") ||
    p.startsWith("is it okay to ") ||
    p.startsWith("is it allowed to ") ||
    p.startsWith("how to ") ||
    p.includes("might leave") ||
    p.includes("planning to leave") ||
    p.includes("thinking of leaving") ||
    p.includes("leaving soon") ||
    p.includes("leaving in ") ||
    p.includes("leaving at ") ||
    p.includes("leave later") ||
    p.includes("what time can i leave") ||
    p.includes("how can i leave early") ||
    p.includes("policy for half day") ||
    p.includes("half day rules") ||
    p.includes("stepping out for lunch") ||
    p.includes("stepping out") ||
    p.includes("going for lunch") ||
    p.includes("lunch break") ||
    p.includes("tea break") ||
    p.includes("coffee break");

  if (isQuestionOrHypothetical) {
    if (
      p.includes("leave") ||
      p.includes("leaving") ||
      p.includes("home") ||
      p.includes("half day") ||
      p.includes("half-day")
    ) {
      return "AMBIGUOUS";
    }
  }

  // Single word or vague queries
  if (p === "leaving" || p === "leave early?" || p === "half day?" || p === "half-day?") {
    return "AMBIGUOUS";
  }

  // 3. Definite Half-Day / Early Departure intents
  // "I am leaving now", "I am going home", "I need to leave early", etc.
  const isLeavingNow =
    p.includes("i am leaving now") ||
    p.includes("i'm leaving now") ||
    p.includes("leaving now") ||
    p.includes("have to leave now") ||
    p.includes("need to leave now") ||
    p.includes("must leave now");

  const isGoingHome =
    p.includes("i am going home") ||
    p.includes("i'm going home") ||
    p.includes("going home now") ||
    p.includes("i am heading home") ||
    p.includes("heading home now") ||
    p.includes("heading home");

  const isLeavingEarly =
    p.includes("need to leave early") ||
    p.includes("have to leave early") ||
    p.includes("want to leave early") ||
    p.includes("i am leaving early") ||
    p.includes("i'm leaving early") ||
    p.includes("leaving early today") ||
    p.includes("leaving early now") ||
    p.includes("leave early today") ||
    p.includes("leave early now") ||
    p === "leave early" ||
    p === "leaving early";

  const isHalfDayDirect =
    p.includes("take a half day") ||
    p.includes("take half day") ||
    p.includes("taking a half day") ||
    p.includes("taking half day") ||
    p.includes("half day leave") ||
    p.includes("half-day leave") ||
    p.includes("half day logout") ||
    p.includes("half-day logout") ||
    p.includes("mark half day") ||
    p.includes("mark half-day") ||
    p.includes("apply half day today") ||
    p.includes("half day today") ||
    p.includes("half-day today") ||
    p.includes("half day now") ||
    p.includes("half-day now") ||
    p === "half day" ||
    p === "half-day";

  if (isLeavingNow || isGoingHome || isLeavingEarly || isHalfDayDirect) {
    return "DEFINITE";
  }

  return "NONE";
}

export async function POST(req: NextRequest) {
  const rateLimit = checkRateLimit(req, 40, 60 * 1000);
  if (!rateLimit.allowed) {
    return rateLimitExceededResponse(rateLimit.resetInSeconds);
  }

  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return applySecurityHeaders(
        NextResponse.json({ error: "Unauthorized session. Please log in." }, { status: 401 })
      );
    }

    const body = await req.json();
    const prompt = sanitizeText(body.message || "").toLowerCase();

    if (!prompt) {
      return applySecurityHeaders(
        NextResponse.json({ error: "Empty message prompt." }, { status: 400 })
      );
    }

    const now = new Date();
    const todayKey = now.toISOString().split("T")[0];
    const timestamp = now.getTime();
    const exactTimeStr = now.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });

    const userRecords = getAttendanceForUser(authUser.email);
    const existingToday = userRecords.find((r) => r.date === todayKey);
    const policy = getSystemSettings();

    // 0. INTENT: AI AGENT-BASED HALF-DAY LEAVE & AUTOMATIC LOGOUT
    const halfDayIntent = classifyHalfDayIntent(prompt);

    if (halfDayIntent === "AMBIGUOUS") {
      return applySecurityHeaders(
        NextResponse.json({
          success: true,
          reply: `⚠️ **Confirm Half-Day Logout**\n\nAre you sure you want to take a half-day and log out of AttendFlow AI now?\n\n• If you are leaving the office now, please reply with **"I am leaving now"** or **"Yes, confirm half-day logout"**.\n• Once confirmed, your check-out time will be recorded, attendance status marked as **Half-Day**, and your session automatically ended.\n• As per company policy, you will not be able to log in again for the remainder of today.`,
          type: "WARNING",
          meta: {
            action: "CONFIRM_HALF_DAY_PROMPT",
            requiresConfirmation: true,
          },
        })
      );
    }

    if (halfDayIntent === "DEFINITE") {
      if (!existingToday) {
        return applySecurityHeaders(
          NextResponse.json({
            success: false,
            reply: `⚠️ You haven't checked in yet today. A half-day departure cannot be recorded without an initial check-in. Would you like me to check you in first?`,
            type: "WARNING",
          })
        );
      }

      if (existingToday.checkOutTime) {
        if (existingToday.status === "Half-Day") {
          return applySecurityHeaders(
            NextResponse.json({
              success: true,
              reply: `⚠️ Your attendance has already been recorded as **Half-Day** today at **${existingToday.checkOutTime}** (Gross: ${existingToday.grossHours}, Net: ${existingToday.netHours}).\n\nIn accordance with TRIVIK company policy, you cannot log in or submit attendance again today. Next login will be permitted on the next working day.`,
              type: "WARNING",
              meta: { action: "HALF_DAY_ALREADY_EXISTS", time: existingToday.checkOutTime },
            })
          );
        } else {
          return applySecurityHeaders(
            NextResponse.json({
              success: true,
              reply: `You already checked out today at **${existingToday.checkOutTime}** (Gross: ${existingToday.grossHours}, Net: ${existingToday.netHours}). Attendance records can only be updated once per day.`,
              type: "CONFIRMATION",
              meta: { action: "CHECK_OUT_ALREADY_EXISTS", time: existingToday.checkOutTime },
            })
          );
        }
      }

      const elapsedMs = Math.max(60000, timestamp - existingToday.checkInTimestamp);
      const totalMins = Math.floor(elapsedMs / 60000);
      const hours = Math.floor(totalMins / 60);
      const mins = totalMins % 60;
      const grossHoursStr = `${hours}h ${mins.toString().padStart(2, "0")}m`;
      const grossHoursFloat = elapsedMs / 3600000;
      const lunchDeductionHours = parseFloat(policy.lunchDeduction || "1.0") || 1.0;
      const netHoursFloat = grossHoursFloat >= 5 ? Math.max(0, grossHoursFloat - lunchDeductionHours) : grossHoursFloat;
      const netHoursStr = `${netHoursFloat.toFixed(1)} hrs`;

      existingToday.checkOutTime = exactTimeStr;
      existingToday.checkOutTimestamp = timestamp;
      existingToday.grossHours = grossHoursStr;
      existingToday.netHours = netHoursStr;
      existingToday.status = "Half-Day";
      existingToday.auditRemarks = `Half-Day Leave via AI Assistant • Clocked out at ${exactTimeStr}. Duration: ${grossHoursStr} (Net: ${netHoursStr}). Session automatically terminated.`;

      saveAttendanceRecord(existingToday);

      // Invalidate active session files across all candidate locations
      for (const sp of getActiveSessionPaths()) {
        try {
          fs.mkdirSync(path.dirname(sp), { recursive: true });
          fs.writeFileSync(
            sp,
            JSON.stringify(
              {
                authenticated: false,
                halfDay: true,
                employeeEmail: authUser.email.toLowerCase(),
                loggedOutAt: Date.now(),
                message: "Half-day leave taken for today. Next login available on next working day.",
              },
              null,
              2
            ),
            "utf8"
          );
        } catch {}
      }

      // Update daily marker files
      const markerPaths = [
        path.resolve(process.cwd(), "database", `.attendance_completed_${todayKey}.json`),
        path.resolve(process.cwd(), "..", "backend", "database", `.attendance_completed_${todayKey}.json`),
        path.resolve(process.cwd(), "backend", "database", `.attendance_completed_${todayKey}.json`),
      ];
      for (const mp of markerPaths) {
        try {
          fs.mkdirSync(path.dirname(mp), { recursive: true });
          fs.writeFileSync(mp, JSON.stringify(existingToday, null, 2), "utf8");
        } catch {}
      }

      logAuditEvent({
        userId: authUser.id,
        eventType: "AI_HALF_DAY_LOGOUT",
        severity: "INFO",
        details: `AI Half-day logout for ${authUser.name} (${authUser.email}) at ${exactTimeStr} (Gross: ${grossHoursStr}, Net: ${netHoursStr})`,
        ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      });

      const replyText = `✅ **Half-Day Attendance Recorded Successfully**\n\n• **Employee:** **${authUser.name}** (${authUser.employeeId})\n• **Departure Time:** **${exactTimeStr}**\n• **Attendance Status:** **Half-Day**\n• **Total Working Hours:** **${grossHoursStr}** (Net Working: **${netHoursStr}**)\n• **Verification Token:** \`${existingToday.token}\`\n\n👋 Your session has been automatically terminated and you have been successfully logged out. In accordance with TRIVIK company policy, you will be able to log in again on the next working day. Have a safe journey!`;

      const response = NextResponse.json({
        success: true,
        reply: replyText,
        type: "HALF_DAY_CONFIRMATION",
        record: existingToday,
        autoLogout: true,
        redirectUrl: "/login?half_day=true",
        meta: {
          action: "HALF_DAY_LOGOUT_SUCCESS",
          time: exactTimeStr,
          status: "Half-Day",
          grossHours: grossHoursStr,
          netHours: netHoursStr,
          token: existingToday.token,
          employeeName: authUser.name,
          employeeId: authUser.employeeId,
        },
      });

      clearAuthCookie(response);
      return applySecurityHeaders(response);
    }

    // 1. INTENT: CHECK IN
    if (
      prompt.includes("check in") ||
      prompt.includes("clock in") ||
      prompt.includes("mark check-in") ||
      prompt.includes("mark attendance") ||
      prompt.includes("sign in")
    ) {
      if (existingToday) {
        return applySecurityHeaders(
          NextResponse.json({
            success: true,
            reply: `You are already checked in for today at **${existingToday.checkInTime}** (${existingToday.status}). Token: \`${existingToday.token}\`.`,
            type: "CONFIRMATION",
            meta: {
              action: "CHECK_IN_ALREADY_EXISTS",
              time: existingToday.checkInTime,
              status: existingToday.status,
            },
          })
        );
      }

      const [startHourStr, startMinStr] = (policy.startTime || "09:00").split(":");
      const shiftStartHour = parseInt(startHourStr, 10) || 9;
      const shiftStartMin = parseInt(startMinStr, 10) || 0;
      const graceMinutes = parseInt(policy.gracePeriod || "10", 10) || 10;

      const totalMinutesFromMidnight = now.getHours() * 60 + now.getMinutes();
      const shiftGraceMinutesFromMidnight = shiftStartHour * 60 + shiftStartMin + graceMinutes;
      const isLate = totalMinutesFromMidnight > shiftGraceMinutesFromMidnight;
      const status: AttendanceRecordServer["status"] = isLate ? "Late Arrival" : "On-Time";

      // Geofence verification against Brigade Rubix
      const geofence = evaluateGeofence(body.latitude, body.longitude, body.accuracy);

      const newRecord: AttendanceRecordServer = {
        id: `ATT-${timestamp}-${Math.floor(100 + Math.random() * 900)}`,
        date: todayKey,
        displayDate: now.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
        shortDate: now.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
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
        markedBy: "TRIVIK Conversational AI Assistant",
        employeeEmail: authUser.email.toLowerCase(),
        employeeName: authUser.name,
        employeeId: authUser.employeeId,
        auditRemarks: isLate
          ? `Late Arrival via AI Assistant • Location: ${geofence.workLocationLabel} (${geofence.remarks})`
          : `On-Time Arrival via AI Assistant • Location: ${geofence.workLocationLabel} (${geofence.remarks})`,
        token: `TRIVIK-AUTH-${Math.floor(100000 + Math.random() * 900000)}`,
      };

      saveAttendanceRecord(newRecord);

      try {
        const sessionPayload = {
          user: {
            id: authUser.id,
            name: authUser.name,
            email: authUser.email,
            employeeId: authUser.employeeId,
            position: authUser.position,
            department: authUser.department,
            role: authUser.role,
            avatar: authUser.avatar,
          },
          attendance: newRecord,
          markedAt: Date.now(),
          source: "chatbot_checkin",
        };
        for (const sp of getActiveSessionPaths()) {
          try {
            fs.mkdirSync(path.dirname(sp), { recursive: true });
            fs.writeFileSync(sp, JSON.stringify(sessionPayload, null, 2), "utf8");
          } catch {}
        }
      } catch (e) {
        console.warn("Could not write active_session.json in chatbot:", e);
      }

      logAuditEvent({
        userId: authUser.id,
        eventType: "AI_CHECK_IN",
        severity: isLate ? "WARN" : "INFO",
        details: `AI Chat check-in for ${authUser.name} at ${exactTimeStr} (${status}) • Location: ${geofence.workLocationLabel}`,
        ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      });

      return applySecurityHeaders(
        NextResponse.json({
          success: true,
          reply: `✅ Successfully checked in at **${exactTimeStr}**!\n\n• **Status**: ${status}\n• **Work Location**: **${geofence.workLocationLabel}** (${geofence.workLocation === "WFO" ? "🏢 Inside authorized Brigade Rubix geofence" : geofence.workLocation === "WFH" ? "🏠 Outside authorized office geofence" : "📍 Location unavailable"})\n• **Verification**: ${geofence.remarks}\n\nYour attendance has been securely recorded into the SQLite database.`,
          type: "CONFIRMATION",
          record: newRecord,
          geofencing: {
            workLocation: geofence.workLocation,
            workLocationLabel: geofence.workLocationLabel,
            distanceMeters: geofence.distanceMeters,
            isInside: geofence.isInsideGeofence,
          },
          meta: { action: "CHECK_IN_SUCCESS", time: exactTimeStr, status },
        })
      );
    }

    // 2. INTENT: CHECK OUT
    if (
      prompt.includes("check out") ||
      prompt.includes("clock out") ||
      prompt.includes("mark check-out") ||
      prompt.includes("punch out") ||
      prompt.includes("sign out") ||
      prompt.includes("shift complete") ||
      prompt.includes("done for the day")
    ) {
      if (!existingToday) {
        return applySecurityHeaders(
          NextResponse.json({
            success: true,
            reply: `⚠️ You haven't checked in yet today. Would you like me to check you in first?`,
            type: "WARNING",
          })
        );
      }

      if (existingToday.checkOutTime) {
        return applySecurityHeaders(
          NextResponse.json({
            success: true,
            reply: `You already checked out today at **${existingToday.checkOutTime}** (Gross: ${existingToday.grossHours}, Net: ${existingToday.netHours}).`,
            type: "CONFIRMATION",
            meta: { action: "CHECK_OUT_ALREADY_EXISTS", time: existingToday.checkOutTime },
          })
        );
      }

      const elapsedMs = timestamp - existingToday.checkInTimestamp;
      const totalMins = Math.floor(elapsedMs / 60000);
      const grossHoursStr = `${Math.floor(totalMins / 60)}h ${(totalMins % 60).toString().padStart(2, "0")}m`;
      const grossHoursFloat = elapsedMs / 3600000;
      const lunchDeductionHours = parseFloat(policy.lunchDeduction || "1.0") || 1.0;
      const netHoursFloat = grossHoursFloat >= 5 ? Math.max(0, grossHoursFloat - lunchDeductionHours) : grossHoursFloat;

      existingToday.checkOutTime = exactTimeStr;
      existingToday.checkOutTimestamp = timestamp;
      existingToday.grossHours = grossHoursStr;
      existingToday.netHours = `${netHoursFloat.toFixed(1)} hrs`;
      existingToday.auditRemarks = `Shift Completed via AI Assistant. Gross: ${grossHoursStr}.`;

      saveAttendanceRecord(existingToday);

      logAuditEvent({
        userId: authUser.id,
        eventType: "AI_CHECK_OUT",
        severity: "INFO",
        details: `AI Chat check-out for ${authUser.name} at ${exactTimeStr} (Net: ${existingToday.netHours})`,
        ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      });

      return applySecurityHeaders(
        NextResponse.json({
          success: true,
          reply: `👋 Check-out recorded at **${exactTimeStr}**! Total active duration: **${grossHoursStr}** (Net Working: **${existingToday.netHours}**). Have a wonderful evening!`,
          type: "CONFIRMATION",
          record: existingToday,
          meta: { action: "CHECK_OUT_SUCCESS", time: exactTimeStr, netHours: existingToday.netHours },
        })
      );
    }

    // 2.5. INTENT: KARNATAKA GOVERNMENT HOLIDAYS & SUNDAYS
    if (
      prompt.includes("holiday") ||
      prompt.includes("holidays") ||
      prompt.includes("sunday") ||
      prompt.includes("sundays") ||
      prompt.includes("karnataka") ||
      prompt.includes("weekly off")
    ) {
      const todayHoliday = getHolidayDetails(new Date());
      const upcoming = getUpcomingKarnatakaHolidays(new Date(), 4);
      const upcomingList = upcoming
        .map((h) => `• **${h.date} (${h.dayOfWeek})**: ${h.name}`)
        .join("\n");

      const currentStatusNote = todayHoliday.isHoliday
        ? `🎉 **Today is an Official Non-Working Day**: **${todayHoliday.name}**\n${todayHoliday.description}`
        : `📅 **Today is a Scheduled Working Day**. The next Karnataka state holiday is **${upcoming[0]?.name || "Upcoming"}** on **${upcoming[0]?.date || ""}**.`;

      return applySecurityHeaders(
        NextResponse.json({
          success: true,
          reply: `🏛️ **Karnataka Government Holidays & Sunday Weekly Off Policy**\n\n${currentStatusNote}\n\n• **Automatic Leave/Holiday:** All official Karnataka Government public holidays and all Sundays are automatically marked as **Leave/Holiday** in your timesheet.\n• **Zero Manual Filing Required:** You do **not** need to manually apply for leave on these days—they are recorded automatically without deducting from your casual/sick leave balance.\n\n📅 **Upcoming Karnataka Government Holidays (2026):**\n${upcomingList}\n\nYou can also view the complete 2026 Karnataka holiday calendar on the **My Attendance** page.`,
          type: "STANDARD",
        })
      );
    }

    // 3. INTENT: LEAVE BALANCES
    if (
      prompt.includes("leave") ||
      prompt.includes("balance") ||
      prompt.includes("vacation") ||
      prompt.includes("sick leave") ||
      prompt.includes("casual leave")
    ) {
      const balances = getLeaveBalances(authUser.id);
      const formattedBalances = balances
        .map((b: any) => `• **${b.categoryName}**: **${b.remaining_days}** days available (${b.used_days} used, ${b.pending_days} pending)`)
        .join("\n");

      return applySecurityHeaders(
        NextResponse.json({
          success: true,
          reply: `📋 Here are your live leave balances for 2026:\n\n${formattedBalances}\n\nTo apply, you can type *"apply for casual leave on YYYY-MM-DD to YYYY-MM-DD reason ..."* or visit the [Leave Application](/employee/leave) page.`,
          type: "STANDARD",
        })
      );
    }

    // 4. INTENT: TODAY STATUS / STATS
    if (
      prompt.includes("status") ||
      prompt.includes("hours") ||
      prompt.includes("summary") ||
      prompt.includes("history")
    ) {
      if (!existingToday) {
        return applySecurityHeaders(
          NextResponse.json({
            success: true,
            reply: `📊 **Today's Status**: You have not checked in today yet. Shift start time is **${policy.startTime || "09:00 AM"}** with a **${policy.gracePeriod || "10"} min** grace period.`,
            type: "STANDARD",
          })
        );
      }

      return applySecurityHeaders(
        NextResponse.json({
          success: true,
          reply: `📊 **Today's Attendance Summary**:\n• Check-In: **${existingToday.checkInTime}** (${existingToday.status})\n• Check-Out: **${existingToday.checkOutTime || "Currently Working / Active"}**\n• Gross Time: **${existingToday.grossHours}**\n• Net Working: **${existingToday.netHours}**\n• Verification Token: \`${existingToday.token}\``,
          type: "STANDARD",
        })
      );
    }

    // 5. INTENT: GENERAL COMPANY POLICIES
    if (
      prompt.includes("policy") ||
      prompt.includes("timing") ||
      prompt.includes("schedule") ||
      prompt.includes("shift")
    ) {
      return applySecurityHeaders(
        NextResponse.json({
          success: true,
          reply: `🏢 **TRIVIK Official Work Policies**:\n• Core Shift Hours: **${policy.startTime || "09:00"} to ${policy.endTime || "18:00"}**\n• Punctuality Grace Period: **${policy.gracePeriod || "10"} minutes** (late threshold after 09:10 AM)\n• Standard Working Target: **${policy.standardHours || "8.0"} hours/day**\n• Automatic Zero-Touch Attendance: Active on laptop boot`,
          type: "STANDARD",
        })
      );
    }

    // 6. DEFAULT HELPFUL FALLBACK
    return applySecurityHeaders(
      NextResponse.json({
        success: true,
        reply: `Hello **${authUser.name}**! I am your TRIVIK AI Attendance Assistant. You can ask me to:\n• *"Check me in"* or *"Check me out"*\n• *"Show my leave balance"*\n• *"What is my attendance status today?"*\n• *"What are the office shift timings?"*`,
        type: "STANDARD",
      })
    );
  } catch (err: any) {
    console.error("Chatbot API Error:", err);
    return applySecurityHeaders(
      NextResponse.json({ error: "Assistant service temporary issue.", details: err?.message }, { status: 500 })
    );
  }
}
