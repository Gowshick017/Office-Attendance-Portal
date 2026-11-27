import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/server/auth";
import { applySecurityHeaders } from "@/lib/server/security";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const user = getAuthUser(req);
    if (!user) {
      return applySecurityHeaders(
        NextResponse.json({ error: "Unauthorized session. Please log in." }, { status: 401 })
      );
    }

    return applySecurityHeaders(
      NextResponse.json({
        success: true,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          position: user.position,
          department: user.department,
          employeeId: user.employeeId,
          role: user.role,
          avatar: user.avatar,
          faceEnrolled: user.faceEnrolled,
          faceEnrolledAt: user.faceEnrolledAt,
        },
      })
    );
  } catch (err: any) {
    return applySecurityHeaders(
      NextResponse.json({ error: "Failed to verify session." }, { status: 500 })
    );
  }
}
