"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import EmployeeSidebar from "@/components/employee/EmployeeSidebar";
import EmployeeHeader from "@/components/employee/EmployeeHeader";
import {
  Clock,
  CalendarCheck,
  CalendarDays,
  ArrowLeft,
  CheckCircle2,
  TrendingUp,
  AlertTriangle,
  Bot,
  Zap,
  MapPin,
  Building2,
  Download,
  Search,
  RefreshCw,
  Filter,
  ShieldCheck,
  Check,
  Calendar,
  XCircle,
  X,
  Sparkles,
} from "lucide-react";
import {
  getCurrentUser,
  getEmployeeTodayRecord,
  getEmployeeAttendanceLogs,
  saveEmployeeLogs,
  calculateLiveActiveDuration,
  syncDatabaseAttendance,
  recordEmployeeCheckIn,
  recordEmployeeCheckOut,
  AttendanceRecord,
  EmployeeProfile,
} from "@/lib/attendanceStorage";
import { getClientLocation, evaluateClientGeofence } from "@/lib/geolocation";
import {
  getHolidayDetails,
  getKarnatakaHolidaysForYear,
  getUpcomingKarnatakaHolidays,
  KarnatakaHoliday,
} from "@/lib/holidays";

export default function EmployeeAttendancePage() {
  const [currentUser, setCurrentUser] = useState<EmployeeProfile | null>(null);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [todayRecord, setTodayRecord] = useState<AttendanceRecord | null>(null);

  // Live session states
  const [isCheckedIn, setIsCheckedIn] = useState(false);
  const [checkInTime, setCheckInTime] = useState<string | null>(null);
  const [checkOutTime, setCheckOutTime] = useState<string | null>(null);
  const [status, setStatus] = useState("Pending");
  const [workLocation, setWorkLocation] = useState<string | null>(null);
  const [distanceFromOffice, setDistanceFromOffice] = useState<number | null>(null);
  const [activeDuration, setActiveDuration] = useState("0h 00m");

  // Interactive & UI states
  const [isSyncing, setIsSyncing] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [lastSyncTime, setLastSyncTime] = useState<string>("");
  const [showHolidayModal, setShowHolidayModal] = useState(false);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [locationFilter, setLocationFilter] = useState("ALL");

  // Official Karnataka Holidays metadata
  const todayHoliday = useMemo(() => getHolidayDetails(new Date()), []);
  const karnatakaHolidaysList = useMemo(() => getKarnatakaHolidaysForYear(2026), []);
  const upcomingHolidays = useMemo(() => getUpcomingKarnatakaHolidays(new Date(), 4), []);

  const updateFromRecord = useCallback((todayRec: AttendanceRecord | null) => {
    if (todayRec) {
      setTodayRecord(todayRec);
      if (todayRec.status === "Holiday") {
        setIsCheckedIn(false);
        setCheckInTime("--:--");
        setCheckOutTime("--:--");
        setStatus("Holiday");
        setWorkLocation("LOCATION_NOT_VERIFIED");
        setDistanceFromOffice(null);
        setActiveDuration("0h 00m (Holiday)");
      } else {
        setIsCheckedIn(true);
        setCheckInTime(todayRec.checkInTime);
        setCheckOutTime(todayRec.checkOutTime || null);
        setStatus(todayRec.status);
        setWorkLocation(todayRec.workLocation || "LOCATION_NOT_VERIFIED");
        setDistanceFromOffice(todayRec.distanceFromOfficeMeters ?? null);
        setActiveDuration(calculateLiveActiveDuration(todayRec));
      }
    } else {
      setTodayRecord(null);
      setIsCheckedIn(false);
      setCheckInTime(null);
      setCheckOutTime(null);
      setStatus("Pending");
      setWorkLocation(null);
      setDistanceFromOffice(null);
      setActiveDuration("0h 00m");
    }
  }, []);

  // Primary authoritative load and sync
  const performSync = useCallback(async (email: string, showIndicator = false) => {
    if (showIndicator) setIsSyncing(true);
    try {
      const freshLogs = await syncDatabaseAttendance(email);
      if (Array.isArray(freshLogs)) {
        setRecords(freshLogs);
      }
      const todayRec = getEmployeeTodayRecord(email);
      updateFromRecord(todayRec);
      setLastSyncTime(new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    } catch (err) {
      console.warn("Sync attendance error:", err);
    } finally {
      if (showIndicator) setIsSyncing(false);
    }
  }, [updateFromRecord]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const u = getCurrentUser();
      setCurrentUser(u);

      // Initial cached load
      const initialLogs = getEmployeeAttendanceLogs(u.email);
      setRecords(initialLogs);
      const initialToday = getEmployeeTodayRecord(u.email);
      updateFromRecord(initialToday);

      // Authoritative database sync
      performSync(u.email, true);

      // Timer 1: Active duration live ticker (every 1s)
      const durationInterval = setInterval(() => {
        const currentToday = getEmployeeTodayRecord(u.email);
        if (currentToday && !currentToday.checkOutTime && currentToday.status !== "Holiday") {
          setActiveDuration(calculateLiveActiveDuration(currentToday));
        }
      }, 1000);

      // Timer 2: Background authoritative sync (every 15s)
      const autoSyncInterval = setInterval(() => {
        performSync(u.email, false);
      }, 15000);

      return () => {
        clearInterval(durationInterval);
        clearInterval(autoSyncInterval);
      };
    }
  }, [performSync, updateFromRecord]);

  // One-Click GPS Check-In
  const handleCheckIn = async () => {
    if (!currentUser) return;
    setActionLoading(true);
    setActionFeedback(null);

    try {
      // 1. Capture high-accuracy device GPS
      const clientLoc = await getClientLocation(6000);

      // 2. Authoritative API Check-in
      const token = localStorage.getItem("trivik_auth_token");
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch("/api/attendance", {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({
          action: "CHECK_IN",
          latitude: clientLoc.latitude,
          longitude: clientLoc.longitude,
          accuracy: clientLoc.accuracy,
        }),
      });

      const data = await res.json();
      if (res.ok && data.record) {
        const verifiedRec: AttendanceRecord = data.record;
        updateFromRecord(verifiedRec);

        setRecords((prev) => {
          const filtered = prev.filter((r) => r.date !== verifiedRec.date);
          return [verifiedRec, ...filtered];
        });

        setActionFeedback({
          type: "success",
          message: `Check-in recorded at ${verifiedRec.checkInTime} (${verifiedRec.status}) • Location: ${verifiedRec.workLocation === "WFO" ? "Office (WFO)" : "Remote (WFH)"}`,
        });
      } else {
        const now = new Date();
        const exactTimeStr = now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
        const geo = evaluateClientGeofence(clientLoc.latitude, clientLoc.longitude, clientLoc.accuracy);

        const fallbackRec = recordEmployeeCheckIn(
          currentUser.email,
          { name: currentUser.name, employeeId: currentUser.employeeId },
          exactTimeStr,
          now.getTime(),
          {
            latitude: clientLoc.latitude,
            longitude: clientLoc.longitude,
            accuracy: clientLoc.accuracy,
            workLocation: geo.workLocation,
            distanceFromOfficeMeters: geo.distanceMeters,
            geofenceStatus: geo.geofenceStatus,
          }
        );

        updateFromRecord(fallbackRec);
        setRecords((prev) => [fallbackRec, ...prev.filter((r) => r.date !== fallbackRec.date)]);
        setActionFeedback({
          type: "success",
          message: `Check-in recorded at ${fallbackRec.checkInTime} (${fallbackRec.status})`,
        });
      }
    } catch (err: any) {
      setActionFeedback({
        type: "error",
        message: err?.message || "Failed to record check-in. Please try again or use the AI Attendance Agent.",
      });
    } finally {
      setActionLoading(false);
      setTimeout(() => setActionFeedback(null), 6000);
    }
  };

  // One-Click Check-Out
  const handleCheckOut = async () => {
    if (!currentUser) return;
    setActionLoading(true);
    setActionFeedback(null);

    try {
      const token = localStorage.getItem("trivik_auth_token");
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch("/api/attendance", {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({ action: "CHECK_OUT" }),
      });

      const data = await res.json();
      if (res.ok && data.record) {
        const finalizedRec: AttendanceRecord = data.record;
        updateFromRecord(finalizedRec);

        setRecords((prev) => {
          const filtered = prev.filter((r) => r.date !== finalizedRec.date);
          return [finalizedRec, ...filtered];
        });

        setActionFeedback({
          type: "success",
          message: `Shift check-out recorded at ${finalizedRec.checkOutTime}. Net working hours: ${finalizedRec.netHours}`,
        });
      } else {
        const outRec = recordEmployeeCheckOut(currentUser.email);
        if (outRec) {
          updateFromRecord(outRec);
          setRecords((prev) => [outRec, ...prev.filter((r) => r.date !== outRec.date)]);
          setActionFeedback({
            type: "success",
            message: `Check-out recorded at ${outRec.checkOutTime}. Net hours: ${outRec.netHours}`,
          });
        } else {
          throw new Error(data?.error || "Unable to finalize shift check-out.");
        }
      }
    } catch (err: any) {
      setActionFeedback({
        type: "error",
        message: err?.message || "Failed to record check-out. Please try again.",
      });
    } finally {
      setActionLoading(false);
      setTimeout(() => setActionFeedback(null), 6000);
    }
  };

  // Export CSV functionality
  const handleExportCSV = () => {
    if (records.length === 0) {
      alert("No attendance records to export yet.");
      return;
    }

    const headers = [
      "Record ID",
      "Employee Name",
      "Employee ID",
      "Work Date",
      "Check-In Time",
      "Check-Out Time",
      "Gross Duration",
      "Net Hours",
      "Work Location",
      "Distance From Office (m)",
      "Status",
      "Audit Remarks",
      "Verification Token",
    ];

    const rows = records.map((r) => [
      r.id,
      `"${r.employeeName}"`,
      r.employeeId,
      r.displayDate,
      r.checkInTime,
      r.checkOutTime || "Active Shift",
      r.grossHours,
      r.netHours,
      r.workLocation || "LOCATION_NOT_VERIFIED",
      r.distanceFromOfficeMeters !== undefined && r.distanceFromOfficeMeters !== null ? r.distanceFromOfficeMeters : "",
      r.status,
      `"${(r.auditRemarks || "").replace(/"/g, '""')}"`,
      r.token || "",
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `TRIVIK_Attendance_${(currentUser?.name || "Employee").replace(/\s+/g, "_")}_${new Date().toISOString().split("T")[0]}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Metrics computation (excludes holidays from missed/late ratios)
  const stats = useMemo(() => {
    const workedRecords = records.filter((r) => r.status !== "Holiday");
    const holidayRecords = records.filter((r) => r.status === "Holiday");
    const totalWorked = workedRecords.length;
    const onTime = workedRecords.filter((r) => r.status === "On-Time").length;
    const late = workedRecords.filter((r) => r.status === "Late Arrival").length;
    const halfDay = workedRecords.filter((r) => r.status === "Half-Day").length;
    const punctuality = totalWorked > 0 ? Math.round((onTime / totalWorked) * 100) : 100;

    let totalNetHoursDecimal = 0;
    records.forEach((r) => {
      const match = (r.netHours || "").match(/([\d.]+)/);
      if (match) {
        totalNetHoursDecimal += parseFloat(match[1]);
      }
    });

    return {
      total: totalWorked,
      holidayCount: holidayRecords.length,
      onTime,
      late,
      halfDay,
      punctuality,
      totalNetHours: totalNetHoursDecimal.toFixed(1),
    };
  }, [records]);

  // Filtered records list
  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      // Search text
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesDate = r.displayDate.toLowerCase().includes(q) || r.date.includes(q);
        const matchesRemarks = (r.auditRemarks || "").toLowerCase().includes(q);
        const matchesToken = (r.token || "").toLowerCase().includes(q);
        if (!matchesDate && !matchesRemarks && !matchesToken) return false;
      }

      // Status Filter
      if (statusFilter !== "ALL") {
        if (statusFilter === "Holiday" && r.status !== "Holiday") return false;
        if (statusFilter !== "Holiday" && r.status !== statusFilter) return false;
      }

      // Location Filter
      if (locationFilter !== "ALL" && r.workLocation !== locationFilter) {
        return false;
      }

      return true;
    });
  }, [records, searchQuery, statusFilter, locationFilter]);

  const todayDateFormatted = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <EmployeeSidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <EmployeeHeader />
        <main className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto w-full">
          {/* Header & Quick Action Hub */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  My Attendance
                </h1>
                <span className="text-[10px] font-bold text-brand-700 bg-brand-50 border border-brand-200 px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                  Self-Service Portal
                </span>
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full uppercase tracking-wider hidden sm:inline-flex">
                  Karnataka Holidays Active
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Complete daily attendance tracking, automated Karnataka State Government holiday credits, and audited timesheets for{" "}
                <strong className="text-slate-800">{currentUser?.name || "Employee"}</strong> ({currentUser?.employeeId || "TT-7821"}).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setShowHolidayModal(true)}
                className="px-3.5 py-2 bg-white border border-amber-300/80 hover:bg-amber-50 text-amber-900 rounded-xl text-xs font-semibold shadow-sm transition flex items-center gap-1.5"
                title="View Karnataka Government Holidays Calendar"
              >
                <Calendar className="w-3.5 h-3.5 text-amber-600" />
                <span>Karnataka Holidays 2026</span>
              </button>

              <button
                onClick={() => currentUser && performSync(currentUser.email, true)}
                disabled={isSyncing}
                title="Synchronize records with server"
                className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold shadow-sm transition flex items-center gap-1.5 disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin text-brand-600" : "text-slate-500"}`} />
                <span>{isSyncing ? "Syncing..." : "Refresh"}</span>
              </button>

              <button
                onClick={handleExportCSV}
                className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold shadow-sm transition flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                <span>Export Timesheet</span>
              </button>

              <Link
                href="/chatbot"
                className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-semibold shadow-sm shadow-brand-500/20 transition flex items-center gap-1.5"
              >
                <Bot className="w-3.5 h-3.5" />
                <span>AI Attendance Chat</span>
              </Link>
            </div>
          </div>

          {/* Action Feedback Banner */}
          {actionFeedback && (
            <div
              className={`p-4 rounded-2xl border text-xs font-semibold flex items-center justify-between transition-all ${
                actionFeedback.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-red-50 border-red-200 text-red-800"
              }`}
            >
              <div className="flex items-center gap-2">
                {actionFeedback.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                )}
                <span>{actionFeedback.message}</span>
              </div>
              <button onClick={() => setActionFeedback(null)} className="text-slate-400 hover:text-slate-600">
                ×
              </button>
            </div>
          )}

          {/* Shift Details Banner */}
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-sm grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
            <div>
              <span className="text-slate-400 uppercase font-semibold text-[11px]">Standard Shift</span>
              <p className="text-base font-bold text-slate-800 mt-1">09:00 AM – 06:00 PM</p>
              <p className="text-slate-500 mt-0.5">Monday to Friday</p>
            </div>
            <div>
              <span className="text-slate-400 uppercase font-semibold text-[11px]">Grace Period</span>
              <p className="text-base font-bold text-emerald-700 mt-1">10 Minutes</p>
              <p className="text-slate-500 mt-0.5">Late threshold: 09:10:01 AM</p>
            </div>
            <div>
              <span className="text-slate-400 uppercase font-semibold text-[11px]">Sundays & Holidays</span>
              <p className="text-base font-bold text-brand-600 mt-1">Automatic Leave</p>
              <p className="text-slate-500 mt-0.5">All Karnataka Govt Holidays & Sundays</p>
            </div>
            <div>
              <span className="text-slate-400 uppercase font-semibold text-[11px]">Required Work Hours</span>
              <p className="text-base font-bold text-brand-600 mt-1">8.0 Hours / Day</p>
              <p className="text-slate-500 mt-0.5">40.0 Hours / Working Week</p>
            </div>
          </div>

          {/* Current Day Live Punch Card (Authoritative Session Card) */}
          <div
            className={`rounded-3xl text-white p-6 sm:p-7 shadow-lg transition-all flex flex-col md:flex-row items-start md:items-center justify-between gap-6 ${
              todayHoliday.isHoliday && !isCheckedIn
                ? "bg-gradient-to-tr from-amber-800 via-indigo-900 to-slate-900 shadow-indigo-900/20"
                : isCheckedIn
                ? "bg-gradient-to-tr from-brand-700 via-indigo-700 to-indigo-800 shadow-brand-500/20"
                : "bg-gradient-to-tr from-slate-800 to-slate-900 shadow-slate-900/20"
            }`}
          >
            <div className="space-y-2.5 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                {todayHoliday.isHoliday && !isCheckedIn ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold backdrop-blur-sm bg-amber-400/25 text-amber-200 border border-amber-300/40">
                    <span>{todayHoliday.type === "GOVERNMENT_HOLIDAY" ? "🎉" : "☀️"}</span>
                    <span>{todayHoliday.badgeLabel}</span>
                  </span>
                ) : (
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold backdrop-blur-sm ${
                      isCheckedIn ? "bg-white/20 text-white" : "bg-amber-500/25 text-amber-200 border border-amber-300/30"
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isCheckedIn
                          ? checkOutTime
                            ? "bg-blue-300"
                            : "bg-emerald-400 animate-ping"
                          : "bg-amber-400 animate-pulse"
                      }`}
                    />
                    {isCheckedIn
                      ? checkOutTime
                        ? "Shift Concluded Today"
                        : "Active Attendance Session"
                      : "Attendance Pending Check-In"}
                  </span>
                )}

                {isCheckedIn && (
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold backdrop-blur-sm ${
                      workLocation === "WFO"
                        ? "bg-emerald-400/25 text-emerald-200 border border-emerald-300/40"
                        : workLocation === "WFH"
                        ? "bg-sky-400/25 text-sky-200 border border-sky-300/40"
                        : "bg-amber-400/25 text-amber-200 border border-amber-300/40"
                    }`}
                  >
                    <MapPin className="w-3 h-3" />
                    {workLocation === "WFO"
                      ? "Work From Office"
                      : workLocation === "WFH"
                      ? "Work From Home"
                      : "Location Not Verified"}
                    {distanceFromOffice !== null && (
                      <span className="font-mono text-[10px] opacity-90">
                        ({distanceFromOffice >= 1000 ? `${(distanceFromOffice / 1000).toFixed(2)}km` : `${distanceFromOffice}m`})
                      </span>
                    )}
                  </span>
                )}
              </div>

              <h2 className="text-2xl sm:text-3xl font-black tracking-tight">{todayDateFormatted}</h2>

              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                {todayHoliday.isHoliday && !isCheckedIn ? (
                  <>
                    <strong className="text-amber-200 text-sm block font-bold mb-1">
                      {todayHoliday.name} • Official Non-Working Day
                    </strong>
                    {todayHoliday.description} This date is automatically registered as a <strong>Leave/Holiday</strong> in your records without requiring you to apply for leave.
                  </>
                ) : isCheckedIn ? (
                  <>
                    Check-in recorded at <strong>{checkInTime}</strong> • Status:{" "}
                    <span className="font-bold underline decoration-indigo-300">{status}</span> • Location:{" "}
                    <strong>
                      {workLocation === "WFO"
                        ? "Work From Office (Inside Brigade Rubix 200m zone)"
                        : workLocation === "WFH"
                        ? `Work From Home (${distanceFromOffice !== null ? `${distanceFromOffice >= 1000 ? `${(distanceFromOffice / 1000).toFixed(2)}km` : `${distanceFromOffice}m`} from Office` : "Outside Geofence"})`
                        : "Location Not Verified (GPS unavailable or accuracy insufficient)"}
                    </strong>{" "}
                    • Active Duration: <strong className="font-mono text-white text-base">{activeDuration}</strong>.
                    {checkOutTime ? (
                      <span className="block mt-1 text-emerald-200">
                        ✓ Shift checked out at <strong>{checkOutTime}</strong>. Total working hours finalized.
                      </span>
                    ) : null}
                  </>
                ) : (
                  <>
                    You haven&apos;t marked your attendance for today yet. Use one-click GPS punch or mark via the AI Agent to start your shift.
                  </>
                )}
              </p>
            </div>

            {/* Quick Punch / AI Actions */}
            <div className="flex flex-wrap sm:flex-col lg:flex-row items-center gap-3 w-full md:w-auto shrink-0">
              {todayHoliday.isHoliday && !isCheckedIn ? (
                <>
                  <div className="w-full sm:w-auto px-4 py-2.5 bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 backdrop-blur-sm">
                    <span>🎉</span>
                    <span>Automatic Leave/Holiday Active</span>
                  </div>

                  <button
                    onClick={handleCheckIn}
                    disabled={actionLoading}
                    title="If you are working overtime on this holiday"
                    className="w-full sm:w-auto px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white font-semibold text-xs rounded-xl backdrop-blur-sm border border-white/20 transition flex items-center justify-center gap-2"
                  >
                    <Zap className="w-3.5 h-3.5 text-amber-300" />
                    <span>Punch Holiday Shift</span>
                  </button>
                </>
              ) : !isCheckedIn ? (
                <>
                  <button
                    onClick={handleCheckIn}
                    disabled={actionLoading}
                    className="w-full sm:w-auto px-5 py-3 bg-white text-brand-700 hover:bg-brand-50 font-bold text-xs rounded-xl shadow-md transition flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    <Zap className="w-4 h-4 text-brand-600 fill-brand-600" />
                    <span>{actionLoading ? "Detecting GPS & Checking In..." : "Check In Now"}</span>
                  </button>

                  <Link
                    href="/chatbot"
                    className="w-full sm:w-auto px-4 py-3 bg-white/10 hover:bg-white/20 text-white font-semibold text-xs rounded-xl backdrop-blur-sm border border-white/20 transition flex items-center justify-center gap-2"
                  >
                    <Bot className="w-4 h-4" />
                    <span>Check In with AI</span>
                  </Link>
                </>
              ) : !checkOutTime ? (
                <>
                  <button
                    onClick={handleCheckOut}
                    disabled={actionLoading}
                    className="w-full sm:w-auto px-5 py-3 bg-white text-rose-700 hover:bg-rose-50 font-bold text-xs rounded-xl shadow-md transition flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    <LogOutIcon className="w-4 h-4 text-rose-600" />
                    <span>{actionLoading ? "Calculating Net Hours..." : "Check Out Now"}</span>
                  </button>

                  <Link
                    href="/chatbot"
                    className="w-full sm:w-auto px-4 py-3 bg-white/10 hover:bg-white/20 text-white font-semibold text-xs rounded-xl backdrop-blur-sm border border-white/20 transition flex items-center justify-center gap-2"
                  >
                    <Bot className="w-4 h-4" />
                    <span>Manage with AI</span>
                  </Link>
                </>
              ) : (
                <div className="flex items-center gap-2 bg-emerald-500/20 border border-emerald-400/30 px-4 py-2.5 rounded-xl text-emerald-200 text-xs font-semibold">
                  <ShieldCheck className="w-4 h-4 text-emerald-300" />
                  <span>Session Audited & Sealed</span>
                </div>
              )}
            </div>
          </div>

          {/* Performance & Punctuality Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Total Worked Days
              </span>
              <p className="text-2xl font-black text-slate-900 mt-1.5">
                {stats.total} <span className="text-xs font-normal text-slate-500">Days</span>
              </p>
              <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
                <CalendarCheck className="w-3 h-3 text-emerald-500" />
                <span>Excludes weekends & holidays</span>
              </p>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Punctuality Rate
              </span>
              <p className="text-2xl font-black text-emerald-600 mt-1.5">
                {stats.punctuality}%
              </p>
              <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
                <TrendingUp className="w-3 h-3 text-emerald-500" />
                <span>{stats.onTime} on-time arrivals</span>
              </p>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Holidays & Offs
              </span>
              <p className="text-2xl font-black text-indigo-600 mt-1.5">
                {stats.holidayCount} <span className="text-xs font-normal text-slate-500">Days</span>
              </p>
              <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-indigo-500" />
                <span>Karnataka Govt & Sundays</span>
              </p>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Net Working Hours
              </span>
              <p className="text-2xl font-black text-brand-600 mt-1.5">
                {stats.totalNetHours} <span className="text-xs font-normal text-slate-500">hrs</span>
              </p>
              <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
                <Clock className="w-3 h-3 text-brand-500" />
                <span>Server-computed net time</span>
              </p>
            </div>
          </div>

          {/* Complete Attendance History & Records Table */}
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm p-5 sm:p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Complete Attendance Records & History
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Permanent, audited timesheets including automatically credited Karnataka Government holidays and Sunday weekly offs.
                  {lastSyncTime && <span className="ml-2 font-mono text-[10px] text-slate-400">• Last synced at {lastSyncTime}</span>}
                </p>
              </div>

              {/* Filters and Search Bar */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by date, holiday..."
                    className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 w-44 sm:w-56"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
                    >
                      ×
                    </button>
                  )}
                </div>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="On-Time">On-Time</option>
                  <option value="Late Arrival">Late Arrival</option>
                  <option value="Half-Day">Half-Day</option>
                  <option value="Holiday">Leave / Holiday</option>
                </select>

                <select
                  value={locationFilter}
                  onChange={(e) => setLocationFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                >
                  <option value="ALL">All Locations</option>
                  <option value="WFO">Work From Office</option>
                  <option value="WFH">Work From Home</option>
                </select>
              </div>
            </div>

            {/* Attendance Table */}
            <div className="overflow-x-auto">
              {filteredRecords.length === 0 ? (
                <div className="py-16 flex flex-col items-center justify-center text-center p-6 bg-slate-50/70 rounded-2xl border border-dashed border-slate-200">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-brand-600 flex items-center justify-center mb-3">
                    <Calendar className="w-6 h-6" />
                  </div>
                  <h4 className="text-base font-bold text-slate-800">
                    {searchQuery || statusFilter !== "ALL" || locationFilter !== "ALL"
                      ? "No records match your filter criteria"
                      : "No Attendance Records Logged Yet"}
                  </h4>
                  <p className="text-xs text-slate-500 max-w-md mt-1 leading-relaxed">
                    {searchQuery || statusFilter !== "ALL" || locationFilter !== "ALL"
                      ? "Try resetting your search query or filters to view all your attendance entries."
                      : `No attendance records have been registered for ${currentUser?.name || "your account"} yet. Check in above or open the AI Attendance Agent to start your timesheet.`}
                  </p>
                  {searchQuery || statusFilter !== "ALL" || locationFilter !== "ALL" ? (
                    <button
                      onClick={() => {
                        setSearchQuery("");
                        setStatusFilter("ALL");
                        setLocationFilter("ALL");
                      }}
                      className="mt-4 px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl text-xs font-semibold transition"
                    >
                      Clear Filters
                    </button>
                  ) : (
                    <button
                      onClick={handleCheckIn}
                      disabled={actionLoading}
                      className="mt-4 px-5 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-sm shadow-brand-500/20"
                    >
                      <Zap className="w-3.5 h-3.5 fill-white" />
                      <span>{actionLoading ? "Checking In..." : "Record First Check-In"}</span>
                    </button>
                  )}
                </div>
              ) : (
                <table className="w-full min-w-[760px] text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-semibold border-y border-slate-200">
                    <tr>
                      <th className="py-3 px-3.5">Work Date</th>
                      <th className="py-3 px-3">Check-In</th>
                      <th className="py-3 px-3">Check-Out</th>
                      <th className="py-3 px-3">Gross Duration</th>
                      <th className="py-3 px-3">Net Hours</th>
                      <th className="py-3 px-3">Work Location</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3.5">Audit Remarks & Token</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
                    {filteredRecords.map((r) => {
                      const isToday = r.date === new Date().toISOString().split("T")[0];
                      const isHoliday = r.status === "Holiday";
                      return (
                        <tr
                          key={r.id}
                          className={
                            isToday
                              ? "bg-emerald-50/40 hover:bg-emerald-50/60 transition"
                              : isHoliday
                              ? "bg-indigo-50/30 hover:bg-indigo-50/50 transition"
                              : "hover:bg-slate-50/70 transition"
                          }
                        >
                          <td className="py-3.5 px-3.5 font-semibold text-slate-900 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <span>{r.displayDate}</span>
                              {isToday && (
                                <span className="bg-emerald-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-md uppercase">
                                  Today
                                </span>
                              )}
                              {isHoliday && (
                                <span className="bg-indigo-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-md uppercase">
                                  Holiday
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-3 font-mono font-bold text-slate-800 whitespace-nowrap">
                            {r.checkInTime}
                          </td>
                          <td className="py-3.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                            {isHoliday ? (
                              <span className="text-slate-400 font-mono">--:--</span>
                            ) : (
                              r.checkOutTime || (
                                <span className="text-brand-600 font-bold bg-brand-50 px-2 py-0.5 rounded-md">
                                  Active Shift
                                </span>
                              )
                            )}
                          </td>
                          <td className="py-3.5 px-3 whitespace-nowrap font-mono text-slate-600">
                            {r.grossHours}
                          </td>
                          <td className="py-3.5 px-3 font-bold text-slate-900 whitespace-nowrap font-mono">
                            {r.netHours}
                          </td>
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            {isHoliday ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">
                                🌴 Official Off
                              </span>
                            ) : (
                              <>
                                <span
                                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                    r.workLocation === "WFO"
                                      ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                      : r.workLocation === "WFH"
                                      ? "bg-indigo-100 text-indigo-800 border border-indigo-300"
                                      : "bg-amber-100 text-amber-800 border border-amber-300"
                                  }`}
                                  title={
                                    r.workLocation === "WFO"
                                      ? `Work From Office (${r.distanceFromOfficeMeters !== undefined && r.distanceFromOfficeMeters !== null ? `${r.distanceFromOfficeMeters}m from Brigade Rubix` : "Inside Geofence"})`
                                      : r.workLocation === "WFH"
                                      ? `Work From Home (${r.distanceFromOfficeMeters !== undefined && r.distanceFromOfficeMeters !== null ? `${r.distanceFromOfficeMeters >= 1000 ? `${(r.distanceFromOfficeMeters / 1000).toFixed(2)} km` : `${r.distanceFromOfficeMeters}m`} from Brigade Rubix` : "Outside Geofence"})`
                                      : "Location Not Verified"
                                  }
                                >
                                  {r.workLocation === "WFO" ? "🏢 WFO" : r.workLocation === "WFH" ? "🏠 WFH" : "📍 Not Verified"}
                                </span>
                                {r.distanceFromOfficeMeters !== undefined && r.distanceFromOfficeMeters !== null && (
                                  <span className="text-[10px] text-slate-400 block font-mono mt-0.5">
                                    {r.distanceFromOfficeMeters >= 1000
                                      ? `${(r.distanceFromOfficeMeters / 1000).toFixed(2)} km`
                                      : `${r.distanceFromOfficeMeters}m`}
                                  </span>
                                )}
                              </>
                            )}
                          </td>
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                r.status === "Holiday"
                                  ? "bg-indigo-100 text-indigo-800 border border-indigo-200"
                                  : r.status === "On-Time"
                                  ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                                  : r.status === "Late Arrival"
                                  ? "bg-amber-100 text-amber-800 border border-amber-200"
                                  : "bg-purple-100 text-purple-800 border border-purple-200"
                              }`}
                            >
                              {r.status === "Holiday" ? "🎉 Leave / Holiday" : r.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-3.5 text-slate-500 text-[11px] max-w-xs">
                            <p className="line-clamp-2" title={r.auditRemarks}>
                              {r.auditRemarks}
                            </p>
                            {r.token && (
                              <span className="font-mono text-[9px] text-slate-400 block mt-0.5">
                                #{r.token}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* Karnataka Government Holidays Modal */}
          {showHolidayModal && (
            <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
                <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">🏛️</span>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        Karnataka State Government Holidays (2026)
                      </h3>
                      <p className="text-xs text-slate-500">
                        Official Gazetted Public Holidays under Section 25 of the N.I. Act
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setShowHolidayModal(false)}
                    className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-5 overflow-y-auto space-y-4">
                  <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-xs text-amber-900">
                    <p className="font-bold flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-amber-600" />
                      <span>Automatic Holiday Credit Rule</span>
                    </p>
                    <p className="mt-1 text-slate-600 text-[11px] leading-relaxed">
                      All Karnataka Government Holidays and all Sundays are automatically marked as <strong>Leave/Holiday</strong> for all employees. You do not need to apply for leave on these dates.
                    </p>
                  </div>

                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                    {karnatakaHolidaysList.map((h, idx) => (
                      <div
                        key={h.date}
                        className={`p-3.5 text-xs flex items-center justify-between gap-4 ${
                          idx % 2 === 0 ? "bg-white" : "bg-slate-50/50"
                        }`}
                      >
                        <div>
                          <p className="font-bold text-slate-900 flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-rose-600 shrink-0" title="Official Karnataka Government Public Holiday" />
                            <span>{h.name}</span>
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {h.dayOfWeek} • {h.isNationalHoliday ? "National Holiday" : "State Public Holiday"}
                          </p>
                        </div>
                        <span className="font-mono text-xs font-bold text-brand-700 bg-brand-50 border border-brand-200 px-2.5 py-1 rounded-lg shrink-0">
                          {h.date}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-4 border-t border-slate-100 flex justify-end bg-slate-50">
                  <button
                    onClick={() => setShowHolidayModal(false)}
                    className="px-5 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-semibold shadow-sm transition"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

function LogOutIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" x2="9" y1="12" y2="12" />
    </svg>
  );
}
