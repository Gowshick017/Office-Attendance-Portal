import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server/auth";
import { getAdminDashboardMetrics, getAllDepartments } from "@/lib/server/db";
import { applySecurityHeaders } from "@/lib/server/security";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const adminAuth = requireAdmin(req);
    if ("errorResponse" in adminAuth) {
      return applySecurityHeaders(adminAuth.errorResponse);
    }

    const url = new URL(req.url);
    const dateParam = url.searchParams.get("date") || undefined;

    const metrics = getAdminDashboardMetrics(dateParam);
    const departments = getAllDepartments();

    // Map records to clean dashboard rows with geofencing classification
    const rows = metrics.records.map((r: any) => ({
      id: r.id,
      employeeId: r.employee_id,
      name: r.employee_name,
      department: r.department || "Engineering",
      checkIn: r.check_in_time,
      checkOut: r.check_out_time || "--",
      grossHours: r.gross_hours,
      netHours: r.net_hours,
      status: r.status === "On-Time" ? "ON_TIME" : r.status === "Late Arrival" ? "LATE" : r.status === "Half-Day" ? "HALF_DAY" : "IN_PROGRESS",
      workLocation: r.work_location || "LOCATION_UNAVAILABLE",
      workLocationLabel: r.work_location === "WFO" ? "Work From Office" : r.work_location === "WFH" ? "Work From Home" : "Location Unavailable",
      distanceFromOfficeMeters: r.distance_from_office_meters,
      geofenceStatus: r.geofence_status || "UNAVAILABLE",
    }));

    return applySecurityHeaders(
      NextResponse.json({
        success: true,
        date: metrics.date,
        kpis: {
          totalStaff: metrics.totalEmployees,
          presentToday: metrics.presentCount,
          onTime: metrics.onTimeCount,
          lateArrivals: metrics.lateCount,
          halfDay: metrics.halfDayCount || 0,
          absent: metrics.absentCount,
          onLeave: metrics.onLeaveCount,
          wfoCount: metrics.wfoCount || 0,
          wfhCount: metrics.wfhCount || 0,
          locationUnavailableCount: metrics.locationUnavailableCount || 0,
          punctualityScore: metrics.punctualityScore,
        },
        rows,
        departments,
      })
    );
  } catch (err: any) {
    console.error("Admin Dashboard API Error:", err);
    return applySecurityHeaders(
      NextResponse.json({ error: "Failed to generate admin dashboard metrics." }, { status: 500 })
    );
  }
}
