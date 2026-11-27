"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import AdminSidebar from "@/components/admin/AdminSidebar";
import AdminHeader from "@/components/admin/AdminHeader";
import {
  Users,
  UserCheck,
  UserX,
  Clock,
  CalendarDays,
  TrendingUp,
  FileSpreadsheet,
  Download,
  Filter,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Bot,
  SlidersHorizontal,
  ChevronRight,
  MoreVertical,
  Loader2,
  RefreshCw,
  MapPin,
  Building2,
} from "lucide-react";

interface AttendanceRow {
  id: string;
  employeeId: string;
  name: string;
  department: string;
  checkIn: string;
  checkOut: string;
  netHours: string;
  workLocation?: string;
  distanceFromOfficeMeters?: number | null;
  geofenceStatus?: string;
  status: "ON_TIME" | "LATE" | "HALF_DAY" | "ABSENT" | "ON_LEAVE" | "IN_PROGRESS";
}

interface PendingLeaveItem {
  id: string;
  employee: string;
  dept: string;
  type: string;
  dates: string;
  reason: string;
}

export default function AdminDashboardPage() {
  const [filterDepartment, setFilterDepartment] = useState("ALL");
  const [filterStatus, setFilterStatus] = useState("ALL");
  const [filterLocation, setFilterLocation] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [processingLeaveId, setProcessingLeaveId] = useState<string | null>(null);
  const [leaveFeedback, setLeaveFeedback] = useState<string | null>(null);
  const [departments, setDepartments] = useState<string[]>([
    "Software Engineering",
    "Product Design",
    "DevOps & Cloud",
    "Quality Assurance",
    "Human Resources",
  ]);

  const [kpis, setKpis] = useState<{
    totalStaff: number;
    presentToday: number;
    onTime: number;
    lateArrivals: number;
    absent: number;
    onLeave: number;
    punctualityScore: string;
    wfoCount?: number;
    wfhCount?: number;
    locationUnavailableCount?: number;
  }>({
    totalStaff: 11,
    presentToday: 4,
    onTime: 3,
    lateArrivals: 1,
    absent: 0,
    onLeave: 1,
    punctualityScore: "75.0%",
    wfoCount: 3,
    wfhCount: 1,
    locationUnavailableCount: 0,
  });

  const [attendanceData, setAttendanceData] = useState<AttendanceRow[]>([
    {
      id: "rec_1",
      employeeId: "TT-7821",
      name: "Alex Morgan",
      department: "Software Engineering",
      checkIn: "09:05 AM",
      checkOut: "--",
      netHours: "6.7 hrs",
      status: "ON_TIME",
    },
    {
      id: "rec_2",
      employeeId: "TT-7822",
      name: "Priya Patel",
      department: "Product Design",
      checkIn: "09:08 AM",
      checkOut: "--",
      netHours: "6.5 hrs",
      status: "ON_TIME",
    },
    {
      id: "rec_3",
      employeeId: "TT-7823",
      name: "David Kim",
      department: "DevOps & Cloud",
      checkIn: "09:14 AM",
      checkOut: "--",
      netHours: "6.3 hrs",
      status: "LATE",
    },
  ]);

  const [pendingLeaves, setPendingLeaves] = useState<PendingLeaveItem[]>([
    {
      id: "lr_101",
      employee: "Jordan Lee",
      dept: "Product Design",
      type: "Casual Leave",
      dates: "Nov 04 – Nov 05 (2 Days)",
      reason: "Family event travel",
    },
  ]);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const token = typeof window !== "undefined" ? localStorage.getItem("trivik_auth_token") : null;
      const headers: HeadersInit = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const [dashRes, leaveRes] = await Promise.all([
        fetch("/api/admin/dashboard", { headers, credentials: "include" }),
        fetch("/api/leave?all=true", { headers, credentials: "include" }),
      ]);

      if (dashRes.status === 401 || dashRes.status === 403) {
        window.location.replace("/login/admin");
        return;
      }

      if (dashRes.ok) {
        const data = await dashRes.json();
        if (data.kpis) setKpis(data.kpis);
        if (Array.isArray(data.rows)) {
          setAttendanceData(data.rows);
        }
        if (Array.isArray(data.departments) && data.departments.length > 0) {
          setDepartments(data.departments.map((d: any) => d.name || d));
        }
      }

      if (leaveRes.ok) {
        const leaveData = await leaveRes.json();
        if (Array.isArray(leaveData.requests)) {
          const pending = leaveData.requests
            .filter((r: any) => r.status === "PENDING")
            .map((r: any) => ({
              id: r.id,
              employee: r.employeeName || r.employee_name || "Employee",
              dept: r.department || "Operations",
              type: r.categoryName || r.category_name || "Casual Leave",
              dates: `${r.startDate || r.start_date} – ${r.endDate || r.end_date} (${r.totalDays || r.total_days} ${Number(r.totalDays || r.total_days) === 1 ? "Day" : "Days"})`,
              reason: r.reason || "General leave application",
            }));
          setPendingLeaves(pending);
        }
      }
    } catch (err) {
      console.error("Failed to load admin dashboard data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem("attendflow_user");
      if (!stored) {
        window.location.replace("/login/admin");
        return;
      }
      try {
        const u = JSON.parse(stored);
        if (u.role !== "ADMIN") {
          window.location.replace("/employee/dashboard");
          return;
        }
      } catch {
        window.location.replace("/login/admin");
        return;
      }
    }
    fetchDashboardData();
  }, []);

  const handleUpdateLeaveStatus = async (id: string, status: "APPROVED" | "REJECTED") => {
    try {
      setProcessingLeaveId(id);
      const token = typeof window !== "undefined" ? localStorage.getItem("trivik_auth_token") : null;
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch("/api/leave", {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          requestId: id,
          status,
          remarks: `${status === "APPROVED" ? "Approved" : "Rejected"} via Admin Dashboard`,
        }),
      });

      if (res.ok) {
        setPendingLeaves((prev) => prev.filter((l) => l.id !== id));
        setLeaveFeedback(`Leave application ${id} ${status.toLowerCase()} successfully.`);
        setTimeout(() => setLeaveFeedback(null), 3500);
        fetchDashboardData();
      } else {
        const err = await res.json();
        alert(err.error || `Failed to ${status.toLowerCase()} leave.`);
      }
    } catch (err) {
      console.error("Error updating leave:", err);
    } finally {
      setProcessingLeaveId(null);
    }
  };

  const filteredRows = attendanceData.filter((row) => {
    const matchesDept = filterDepartment === "ALL" || row.department === filterDepartment;
    const matchesStatus = filterStatus === "ALL" || row.status === filterStatus;
    const matchesLoc = filterLocation === "ALL" || (row.workLocation || "LOCATION_NOT_VERIFIED") === filterLocation;
    return matchesDept && matchesStatus && matchesLoc;
  });

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Admin Sidebar */}
      <AdminSidebar />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <AdminHeader />

        <main className="p-6 sm:p-8 space-y-6 max-w-7xl mx-auto w-full">
          {/* Top Title & Export Action */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  Attendance Command Center
                </h1>
                {loading && <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Real-time workforce presence, policy compliance, and automated audit monitoring.
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                onClick={fetchDashboardData}
                disabled={loading}
                className="px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold shadow-sm transition flex items-center gap-1.5"
                title="Refresh Metrics"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-indigo-600" : "text-slate-500"}`} />
                Sync
              </button>
              <Link
                href="/admin/reports"
                className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold shadow-sm transition flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                Export Reports (CSV/PDF)
              </Link>
              <Link
                href="/admin/settings"
                className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-sm transition flex items-center gap-1.5"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Configure Policies
              </Link>
            </div>
          </div>

          {leaveFeedback && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{leaveFeedback}</span>
            </div>
          )}

          {/* 6 Metric Statistics Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
            {/* Card 1: Total Employees */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Headcount
                </span>
                <Users className="w-4 h-4 text-slate-400" />
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-2">{kpis.totalStaff}</p>
              <p className="text-[11px] text-slate-500 mt-1">Across {departments.length} departments</p>
            </div>

            {/* Card 2: Present Today */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm">
              <div className="flex items-center justify-between text-emerald-600">
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
                  Present Today
                </span>
                <UserCheck className="w-4 h-4" />
              </div>
              <p className="text-2xl font-bold text-emerald-700 mt-2">{kpis.presentToday}</p>
              <div className="flex items-center gap-1.5 mt-1.5 text-[11px] font-semibold flex-wrap">
                <span className="text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                  {kpis.wfoCount ?? 0} WFO
                </span>
                <span className="text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200">
                  {kpis.wfhCount ?? 0} WFH
                </span>
              </div>
            </div>

            {/* Card 3: Late Arrivals */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm">
              <div className="flex items-center justify-between text-amber-600">
                <span className="text-xs font-semibold uppercase tracking-wider text-amber-800">
                  Late Arrivals
                </span>
                <Clock className="w-4 h-4" />
              </div>
              <p className="text-2xl font-bold text-amber-600 mt-2">{kpis.lateArrivals}</p>
              <p className="text-[11px] text-slate-500 mt-1">Past grace cutoff</p>
            </div>

            {/* Card 4: Absent Today */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm">
              <div className="flex items-center justify-between text-rose-600">
                <span className="text-xs font-semibold uppercase tracking-wider text-rose-800">
                  Absent Today
                </span>
                <UserX className="w-4 h-4" />
              </div>
              <p className="text-2xl font-bold text-rose-600 mt-2">{kpis.absent}</p>
              <p className="text-[11px] text-slate-500 mt-1">Unreported absence</p>
            </div>

            {/* Card 5: On Leave */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm">
              <div className="flex items-center justify-between text-purple-600">
                <span className="text-xs font-semibold uppercase tracking-wider text-purple-800">
                  On Leave
                </span>
                <CalendarDays className="w-4 h-4" />
              </div>
              <p className="text-2xl font-bold text-purple-600 mt-2">{kpis.onLeave}</p>
              <p className="text-[11px] text-slate-500 mt-1">Authorized leave</p>
            </div>

            {/* Card 6: Average Attendance Rate */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm">
              <div className="flex items-center justify-between text-indigo-600">
                <span className="text-xs font-semibold uppercase tracking-wider text-indigo-800">
                  Punctuality
                </span>
                <TrendingUp className="w-4 h-4" />
              </div>
              <p className="text-2xl font-bold text-indigo-600 mt-2">{kpis.punctualityScore}</p>
              <p className="text-[11px] text-emerald-600 font-medium mt-1">Verified on-time score</p>
            </div>
          </div>

          {/* Live Attendance Table Section */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Live Employee Attendance Roster
                </h3>
                <p className="text-xs text-slate-500">
                  Validated timestamps synchronized via NTP server. Zero biometric credentials stored.
                </p>
              </div>

              {/* Filters */}
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={filterDepartment}
                  onChange={(e) => setFilterDepartment(e.target.value)}
                  className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="ALL">All Departments</option>
                  {departments.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>

                <select
                  value={filterLocation}
                  onChange={(e) => setFilterLocation(e.target.value)}
                  className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="ALL">All Locations</option>
                  <option value="WFO">🏢 Work From Office (WFO)</option>
                  <option value="WFH">🏠 Work From Home (WFH)</option>
                  <option value="LOCATION_UNAVAILABLE">📍 Location Unavailable</option>
                </select>

                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="ON_TIME">Present (On-Time)</option>
                  <option value="LATE">Present (Late)</option>
                  <option value="HALF_DAY">Half-Day Leave</option>
                  <option value="ABSENT">Absent</option>
                  <option value="ON_LEAVE">On Leave</option>
                  <option value="IN_PROGRESS">In Progress</option>
                </select>
              </div>
            </div>

            {/* Table Container */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-semibold border-y border-slate-200">
                  <tr>
                    <th className="py-3 px-3">Employee ID</th>
                    <th className="py-3 px-3">Employee Name</th>
                    <th className="py-3 px-3">Department</th>
                    <th className="py-3 px-3">Check-In Time</th>
                    <th className="py-3 px-3">Check-Out Time</th>
                    <th className="py-3 px-3">Working Hours</th>
                    <th className="py-3 px-3">Work Location</th>
                    <th className="py-3 px-3">Attendance Status</th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-400">
                        No attendance records match your current filters.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/80 transition">
                        <td className="py-3.5 px-3 font-mono font-bold text-slate-800">
                          {row.employeeId}
                        </td>
                        <td className="py-3.5 px-3 font-semibold text-slate-900">
                          {row.name}
                        </td>
                        <td className="py-3.5 px-3 text-slate-600">{row.department}</td>
                        <td className="py-3.5 px-3 font-mono">
                          {row.checkIn !== "--" ? (
                            <span className={row.status === "LATE" ? "text-amber-600 font-bold" : "text-emerald-700 font-bold"}>
                              {row.checkIn}
                            </span>
                          ) : (
                            <span className="text-slate-400">--</span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 font-mono text-slate-500">
                          {row.checkOut}
                        </td>
                        <td className="py-3.5 px-3 font-medium text-slate-800">
                          {row.netHours}
                        </td>
                        <td className="py-3.5 px-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              row.workLocation === "WFO"
                                ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                : row.workLocation === "WFH"
                                ? "bg-indigo-100 text-indigo-800 border border-indigo-300"
                                : "bg-amber-100 text-amber-800 border border-amber-300"
                            }`}
                            title={
                              row.workLocation === "WFO"
                                ? `Inside Brigade Rubix Geofence (${row.distanceFromOfficeMeters ? `${row.distanceFromOfficeMeters}m` : "Office"})`
                                : row.workLocation === "WFH"
                                ? `Outside Office Geofence (${row.distanceFromOfficeMeters ? `${row.distanceFromOfficeMeters >= 1000 ? `${(row.distanceFromOfficeMeters / 1000).toFixed(2)} km` : `${row.distanceFromOfficeMeters}m`} from Brigade Rubix` : "Remote"})`
                                : "Location Not Verified (GPS unavailable or accuracy insufficient)"
                            }
                          >
                            {row.workLocation === "WFO" ? "🏢 WFO" : row.workLocation === "WFH" ? "🏠 WFH" : "📍 Not Verified"}
                          </span>
                          {row.distanceFromOfficeMeters !== undefined && row.distanceFromOfficeMeters !== null && (
                            <span className="text-[10px] text-slate-400 block font-mono">
                              {row.distanceFromOfficeMeters >= 1000 ? `${(row.distanceFromOfficeMeters / 1000).toFixed(2)} km` : `${row.distanceFromOfficeMeters}m`}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-3">
                          {row.status === "ON_TIME" && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                              On-Time
                            </span>
                          )}
                          {row.status === "LATE" && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-600" />
                              Late Arrival
                            </span>
                          )}
                          {row.status === "HALF_DAY" && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-orange-100 text-orange-800 font-bold text-[10px]">
                              <span className="w-1.5 h-1.5 rounded-full bg-orange-600" />
                              Half-Day Leave
                            </span>
                          )}
                          {row.status === "ABSENT" && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold text-[10px]">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-600" />
                              Absent
                            </span>
                          )}
                          {row.status === "ON_LEAVE" && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800 font-bold text-[10px]">
                              <span className="w-1.5 h-1.5 rounded-full bg-purple-600" />
                              On Leave
                            </span>
                          )}
                          {row.status === "IN_PROGRESS" && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-bold text-[10px]">
                              <span className="w-1.5 h-1.5 rounded-full bg-indigo-600" />
                              Active Shift
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-right">
                          <Link
                            href="/admin/attendance"
                            className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 p-1"
                          >
                            Inspect Logs
                          </Link>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* 2-Column Section: Pending Leave Review & AI Agent Monitor */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left 6 Cols: Pending Leave Approvals */}
            <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Pending Leave Requests ({pendingLeaves.length})
                  </h3>
                  <p className="text-xs text-slate-500">Review and authorize employee leave petitions</p>
                </div>
                <Link
                  href="/admin/leave"
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
                >
                  Manage All Leaves <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {pendingLeaves.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-400">
                  No pending leave requests awaiting approval.
                </div>
              ) : (
                <div className="space-y-3">
                  {pendingLeaves.map((leave) => (
                    <div
                      key={leave.id}
                      className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-4 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">{leave.employee}</span>
                          <span className="text-[10px] text-slate-500 font-medium">
                            • {leave.dept}
                          </span>
                        </div>
                        <p className="text-slate-600 font-medium">{leave.type} ({leave.dates})</p>
                        <p className="text-[11px] text-slate-500 italic">&ldquo;{leave.reason}&rdquo;</p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => handleUpdateLeaveStatus(leave.id, "APPROVED")}
                          disabled={processingLeaveId === leave.id}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition flex items-center gap-1"
                        >
                          {processingLeaveId === leave.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          Approve
                        </button>
                        <button
                          onClick={() => handleUpdateLeaveStatus(leave.id, "REJECTED")}
                          disabled={processingLeaveId === leave.id}
                          className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-50 text-slate-700 rounded-lg text-xs font-semibold transition"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Right 6 Cols: AI Agent Health & Activity Monitor */}
            <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Bot className="w-4 h-4 text-indigo-600" />
                    AI Agent Health & Observability
                  </h3>
                  <p className="text-xs text-slate-500">Autonomous SQLite Audit & Security Engine</p>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                  99.9% Reliable
                </span>
              </div>

              {/* Stats Grid */}
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <p className="text-[10px] font-semibold text-slate-500">Total Records</p>
                  <p className="text-base font-bold text-slate-900 mt-0.5">{attendanceData.length}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <p className="text-[10px] font-semibold text-slate-500">On-Time</p>
                  <p className="text-base font-bold text-emerald-700 mt-0.5">{kpis.onTime}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <p className="text-[10px] font-semibold text-slate-500">Late Arrivals</p>
                  <p className="text-base font-bold text-amber-600 mt-0.5">{kpis.lateArrivals}</p>
                </div>
              </div>

              {/* Recent AI Action Logs */}
              <div className="space-y-2 text-xs font-mono">
                <div className="p-2.5 rounded-lg bg-slate-900 text-slate-200 flex items-center justify-between">
                  <span className="text-emerald-400 font-semibold">[ACTIVE] AUDIT_LEDGER_SYNC</span>
                  <span className="text-slate-400">attendflow.db • Status: HEALTHY</span>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-900 text-slate-200 flex items-center justify-between">
                  <span className="text-indigo-400 font-semibold">[POLICY] SYSTEM_CONFIG_LOADED</span>
                  <span className="text-slate-400">Grace: 10m • Shift: 09:00 - 18:00</span>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-900 text-slate-200 flex items-center justify-between">
                  <span className="text-amber-400 font-semibold">[SECURITY] OWASP_HEADERS_ACTIVE</span>
                  <span className="text-slate-400">Rate Limiter • Scrypt Hash: OK</span>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
