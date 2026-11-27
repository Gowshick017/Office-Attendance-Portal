import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, requireAdmin } from "@/lib/server/auth";
import { getSystemSettings, updateSystemSettings } from "@/lib/server/db";
import { applySecurityHeaders, sanitizeText, logAuditEvent } from "@/lib/server/security";

export const dynamic = "force-dynamic";

/**
 * GET /api/settings
 * Retrieves company attendance policies and thresholds.
 */
export async function GET(req: NextRequest) {
  try {
    const auth = getAuthUser(req);
    if (!auth) {
      return applySecurityHeaders(
        NextResponse.json({ error: "Unauthorized session. Please log in." }, { status: 401 })
      );
    }

    const settings = getSystemSettings();
    return applySecurityHeaders(
      NextResponse.json({
        success: true,
        settings,
      })
    );
  } catch (err: any) {
    return applySecurityHeaders(
      NextResponse.json({ error: "Failed to read system settings." }, { status: 500 })
    );
  }
}

/**
 * POST /api/settings
 * Admin updates company attendance parameters and automated sweeper policies.
 */
export async function POST(req: NextRequest) {
  try {
    const adminAuth = requireAdmin(req);
    if ("errorResponse" in adminAuth) {
      return applySecurityHeaders(adminAuth.errorResponse);
    }

    const body = await req.json();
    const cleanSettings: Record<string, string> = {};

    if (body.startTime) cleanSettings.startTime = sanitizeText(body.startTime);
    if (body.endTime) cleanSettings.endTime = sanitizeText(body.endTime);
    if (body.gracePeriod) cleanSettings.gracePeriod = sanitizeText(body.gracePeriod);
    if (body.standardHours) cleanSettings.standardHours = sanitizeText(body.standardHours);
    if (body.lunchDeduction) cleanSettings.lunchDeduction = sanitizeText(body.lunchDeduction);
    if (body.absenceCutoff) cleanSettings.absenceCutoff = sanitizeText(body.absenceCutoff);
    if (body.cameraMode) cleanSettings.cameraMode = sanitizeText(body.cameraMode);
    if (body.desktopToast !== undefined) cleanSettings.desktopToast = String(body.desktopToast);
    if (body.soundChime !== undefined) cleanSettings.soundChime = String(body.soundChime);

    updateSystemSettings(cleanSettings);

    logAuditEvent({
      userId: adminAuth.user.id,
      eventType: "POLICY_UPDATED",
      severity: "INFO",
      details: `Admin ${adminAuth.user.name} updated attendance policies (${JSON.stringify(cleanSettings)})`,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
    });

    const refreshed = getSystemSettings();
    return applySecurityHeaders(
      NextResponse.json({
        success: true,
        message: "Attendance policies and schedules saved to database successfully.",
        settings: refreshed,
      })
    );
  } catch (err: any) {
    console.error("Settings POST API error:", err);
    return applySecurityHeaders(
      NextResponse.json({ error: err?.message || "Failed to update settings." }, { status: 400 })
    );
  }
}
