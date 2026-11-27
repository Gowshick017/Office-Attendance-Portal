import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { clearAuthCookie, getAuthUser } from "@/lib/server/auth";
import { applySecurityHeaders, logAuditEvent } from "@/lib/server/security";
import { getActiveSessionPaths } from "@/lib/server/paths";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    if (authUser) {
      logAuditEvent({
        userId: authUser.id,
        eventType: "LOGOUT",
        severity: "INFO",
        details: `User logged out (${authUser.email})`,
        ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
      });
    }

    // Clear and invalidate active session files across all locations
    const sessionPaths = getActiveSessionPaths();
    for (const p of sessionPaths) {
      try {
        if (fs.existsSync(p)) {
          fs.unlinkSync(p);
        }
      } catch {
        try {
          fs.writeFileSync(p, JSON.stringify({ authenticated: false, loggedOutAt: Date.now() }), "utf8");
        } catch {}
      }
    }

    const response = NextResponse.json({
      success: true,
      message: "Session ended successfully.",
    });

    clearAuthCookie(response);
    return applySecurityHeaders(response);
  } catch (err: any) {
    return applySecurityHeaders(
      NextResponse.json({ error: "Logout failed." }, { status: 500 })
    );
  }
}
