import { NextRequest, NextResponse } from "next/server";
import {
  getPrimaryOfficeLocation,
  getOfficeLocations,
  evaluateGeofence,
  getAllAttendance,
} from "@/lib/server/db";
import { applySecurityHeaders } from "@/lib/server/security";

export const dynamic = "force-dynamic";

/**
 * GET /api/geofence
 * Returns official office configuration and today's WFO / WFH distribution.
 */
export async function GET() {
  try {
    const office = getPrimaryOfficeLocation();
    const allOffices = getOfficeLocations();
    const todayIso = new Date().toISOString().split("T")[0];
    const todayLogs = getAllAttendance({ date: todayIso });

    const wfoCount = todayLogs.filter((r) => r.workLocation === "WFO").length;
    const wfhCount = todayLogs.filter((r) => r.workLocation === "WFH").length;
    const unavailableCount = todayLogs.filter((r) => r.workLocation === "LOCATION_UNAVAILABLE").length;

    return applySecurityHeaders(
      NextResponse.json({
        success: true,
        office: {
          id: office.id,
          name: office.name,
          address: office.address,
          latitude: office.latitude,
          longitude: office.longitude,
          radiusMeters: office.radiusMeters,
          isAuthorized: office.isAuthorized,
        },
        allOffices,
        todaySummary: {
          date: todayIso,
          totalMarked: todayLogs.length,
          workFromOfficeCount: wfoCount,
          workFromHomeCount: wfhCount,
          locationUnavailableCount: unavailableCount,
        },
      })
    );
  } catch (err: any) {
    return applySecurityHeaders(
      NextResponse.json({ error: "Failed to fetch geofencing configuration", details: err?.message }, { status: 500 })
    );
  }
}

/**
 * POST /api/geofence
 * Test & evaluate GPS coordinates against authorized office boundary (Dry run).
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { latitude, longitude, accuracy } = body;

    const evaluation = evaluateGeofence(latitude, longitude, accuracy);

    return applySecurityHeaders(
      NextResponse.json({
        success: true,
        evaluation,
      })
    );
  } catch (err: any) {
    return applySecurityHeaders(
      NextResponse.json({ error: "Failed to evaluate geofence coordinates", details: err?.message }, { status: 500 })
    );
  }
}
