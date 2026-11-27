import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, requireAdmin } from "@/lib/server/auth";
import { calculateLeaveDeductibleDays } from "@/lib/holidays";
import {
  getLeaveCategories,
  getLeaveBalances,
  getAllLeaveRequests,
  getUserLeaveRequests,
  createLeaveRequest,
  updateLeaveRequestStatus,
} from "@/lib/server/db";
import {
  checkRateLimit,
  rateLimitExceededResponse,
  applySecurityHeaders,
  sanitizeText,
  validateIsoDate,
  logAuditEvent,
} from "@/lib/server/security";

export const dynamic = "force-dynamic";

/**
 * GET /api/leave
 * Retrieves leave balances, categories, and applications.
 * Admins can pass ?all=true to view the entire workforce leave queue.
 */
export async function GET(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return applySecurityHeaders(
        NextResponse.json({ error: "Unauthorized session. Please log in." }, { status: 401 })
      );
    }

    const url = new URL(req.url);
    const viewAll = url.searchParams.get("all") === "true";
    const statusFilter = url.searchParams.get("status") || undefined;
    const categories = getLeaveCategories();

    // Admin viewing workforce leave applications
    if (viewAll && authUser.role === "ADMIN") {
      const allRequests = getAllLeaveRequests(statusFilter);
      return applySecurityHeaders(
        NextResponse.json({
          success: true,
          categories,
          requests: allRequests,
          pendingCount: allRequests.filter((r) => r.status === "PENDING").length,
        })
      );
    }

    // Employee viewing their own balances and requests
    const balances = getLeaveBalances(authUser.id);
    const myRequests = getUserLeaveRequests(authUser.id);

    return applySecurityHeaders(
      NextResponse.json({
        success: true,
        categories,
        balances,
        requests: myRequests,
        pendingCount: myRequests.filter((r) => r.status === "PENDING").length,
      })
    );
  } catch (err: any) {
    console.error("Leave GET API error:", err);
    return applySecurityHeaders(
      NextResponse.json({ error: "Failed to fetch leave information.", details: err?.message }, { status: 500 })
    );
  }
}

/**
 * POST /api/leave
 * Employee submits an advance leave request.
 * Enforces date validations, balance sufficiency, and atomic pending balance reserve.
 */
export async function POST(req: NextRequest) {
  const rateLimit = checkRateLimit(req, 20, 60 * 1000);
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
    const categoryCode = sanitizeText(body.categoryCode || body.category || "CASUAL").toUpperCase();
    const startDate = sanitizeText(body.startDate || "");
    const endDate = sanitizeText(body.endDate || "");
    const reason = sanitizeText(body.reason || "");

    // 1. Validate dates
    if (!validateIsoDate(startDate) || !validateIsoDate(endDate)) {
      return applySecurityHeaders(
        NextResponse.json(
          { error: "Invalid date format. Expected YYYY-MM-DD." },
          { status: 400 }
        )
      );
    }

    const startObj = new Date(startDate);
    const endObj = new Date(endDate);

    if (startObj > endObj) {
      return applySecurityHeaders(
        NextResponse.json(
          { error: "Start date cannot be after end date." },
          { status: 400 }
        )
      );
    }

    // Calculate deductible working days (automatically excludes Karnataka Government holidays and Sundays)
    const leaveCalc = calculateLeaveDeductibleDays(startDate, endDate);

    if (leaveCalc.deductibleDays === 0) {
      return applySecurityHeaders(
        NextResponse.json(
          {
            error: "The requested date(s) fall entirely on Karnataka Government Holidays or Sunday Weekly Offs. These days are automatically marked as Leave/Holiday in the system, so no manual leave application is needed!",
            isAutomaticHoliday: true,
            breakdown: leaveCalc.breakdown,
          },
          { status: 400 }
        )
      );
    }

    const totalDays = leaveCalc.deductibleDays;

    // 2. Validate reason
    if (!reason || reason.length < 3) {
      return applySecurityHeaders(
        NextResponse.json(
          { error: "Please provide a valid reason for the leave application (at least 3 characters)." },
          { status: 400 }
        )
      );
    }

    const holidayExclusionNote =
      leaveCalc.holidaysCount + leaveCalc.sundaysCount > 0
        ? ` [Auto-excluded ${leaveCalc.holidaysCount} Karnataka holiday(s) and ${leaveCalc.sundaysCount} Sunday(s)]`
        : "";

    // 3. Create request in SQLite
    const created = createLeaveRequest({
      userEmail: authUser.email,
      categoryCode,
      startDate,
      endDate,
      totalDays,
      reason: `${reason}${holidayExclusionNote}`,
    });

    logAuditEvent({
      userId: authUser.id,
      eventType: "LEAVE_APPLIED",
      severity: "INFO",
      details: `Leave requested: ${authUser.name} (${categoryCode}, ${startDate} to ${endDate}, ${totalDays} days)`,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
    });

    return applySecurityHeaders(
      NextResponse.json(
        {
          success: true,
          message: "Leave application submitted successfully. Pending HR review.",
          request: created,
        },
        { status: 201 }
      )
    );
  } catch (err: any) {
    console.error("Leave POST API error:", err);
    return applySecurityHeaders(
      NextResponse.json(
        { error: err?.message || "Failed to submit leave request." },
        { status: 400 }
      )
    );
  }
}

/**
 * PATCH /api/leave
 * Admin authorizes or declines an employee leave application.
 */
export async function PATCH(req: NextRequest) {
  try {
    const adminAuth = requireAdmin(req);
    if ("errorResponse" in adminAuth) {
      return applySecurityHeaders(adminAuth.errorResponse);
    }

    const body = await req.json();
    const requestId = sanitizeText(body.requestId || body.id || "");
    const status = sanitizeText(body.status || "").toUpperCase() as "APPROVED" | "REJECTED";
    const remarks = sanitizeText(body.remarks || "");

    if (!requestId) {
      return applySecurityHeaders(
        NextResponse.json({ error: "Missing required requestId parameter." }, { status: 400 })
      );
    }

    if (status !== "APPROVED" && status !== "REJECTED") {
      return applySecurityHeaders(
        NextResponse.json({ error: "Invalid status. Must be APPROVED or REJECTED." }, { status: 400 })
      );
    }

    const updated = updateLeaveRequestStatus(requestId, status, adminAuth.user, remarks);

    logAuditEvent({
      userId: adminAuth.user.id,
      eventType: `LEAVE_${status}`,
      severity: "INFO",
      details: `Admin ${adminAuth.user.name} marked leave request ${requestId} as ${status}`,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
    });

    return applySecurityHeaders(
      NextResponse.json({
        success: true,
        message: `Leave application ${requestId} has been ${status.toLowerCase()}.`,
        result: updated,
      })
    );
  } catch (err: any) {
    console.error("Leave PATCH API error:", err);
    return applySecurityHeaders(
      NextResponse.json(
        { error: err?.message || "Failed to update leave application." },
        { status: 400 }
      )
    );
  }
}
