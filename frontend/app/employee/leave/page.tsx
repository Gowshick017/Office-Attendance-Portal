"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import EmployeeSidebar from "@/components/employee/EmployeeSidebar";
import EmployeeHeader from "@/components/employee/EmployeeHeader";
import {
  CalendarDays,
  Plus,
  CheckCircle2,
  Clock,
  AlertCircle,
  Loader2,
  Calendar,
  Sparkles,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import {
  calculateLeaveDeductibleDays,
  getKarnatakaHolidaysForYear,
  getUpcomingKarnatakaHolidays,
  KarnatakaHoliday,
} from "@/lib/holidays";

interface LeaveBalance {
  category_code: string;
  categoryName: string;
  allocated_days: number;
  used_days: number;
  pending_days: number;
  remaining_days: number;
}

interface LeaveRequestItem {
  id: string;
  category_code: string;
  leave_type_name: string;
  start_date: string;
  end_date: string;
  total_days: number;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewer_name?: string;
  applied_at: string;
}

export default function EmployeeLeavePage() {
  const [leaveType, setLeaveType] = useState("CASUAL");
  const [startDate, setStartDate] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().split("T")[0];
  });
  const [endDate, setEndDate] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().split("T")[0];
  });
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [submitted, setSubmitted] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [showHolidaysList, setShowHolidaysList] = useState(false);

  const [balances, setBalances] = useState<LeaveBalance[]>([]);
  const [leaveHistory, setLeaveHistory] = useState<LeaveRequestItem[]>([]);

  // Real-time calculation of deductible days excluding Karnataka Govt Holidays and Sundays
  const leaveCalc = useMemo(() => {
    if (!startDate || !endDate) return null;
    try {
      if (startDate > endDate) return null;
      return calculateLeaveDeductibleDays(startDate, endDate);
    } catch {
      return null;
    }
  }, [startDate, endDate]);

  const allHolidays2026 = useMemo(() => getKarnatakaHolidaysForYear(2026), []);
  const upcomingHolidays = useMemo(() => getUpcomingKarnatakaHolidays(new Date(), 4), []);

  const loadLeaveData = async () => {
    try {
      setFetching(true);
      const token = typeof window !== "undefined" ? localStorage.getItem("trivik_auth_token") : null;
      const headers: HeadersInit = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch("/api/leave", { headers, credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        if (data.balances) setBalances(data.balances);
        if (data.requests) setLeaveHistory(data.requests);
      }
    } catch (err) {
      console.error("Failed to load leave data:", err);
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    loadLeaveData();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");
    setSubmitted(false);

    if (leaveCalc && leaveCalc.deductibleDays === 0) {
      setErrorMessage(
        "The selected date(s) fall entirely on Karnataka Government Holidays or Sunday Weekly Offs. These days are automatically marked as Leave/Holiday in your attendance record, so no manual leave application is needed!"
      );
      return;
    }

    if (!reason.trim()) {
      setErrorMessage("Please enter a brief explanation for the leave request.");
      return;
    }

    try {
      setLoading(true);
      const token = typeof window !== "undefined" ? localStorage.getItem("trivik_auth_token") : null;
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch("/api/leave", {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({
          categoryCode: leaveType,
          startDate,
          endDate,
          reason: reason.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to submit leave request.");
      }

      setSubmitted(true);
      setReason("");
      await loadLeaveData();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to submit leave application.");
    } finally {
      setLoading(false);
    }
  };

  // Helper getters for card metrics
  const getCatBalance = (code: string) => {
    const b = balances.find((bal) => bal.category_code === code);
    return {
      allocated: b ? b.allocated_days : 12,
      used: b ? b.used_days : 0,
      remaining: b ? b.remaining_days : 12,
      pending: b ? b.pending_days : 0,
    };
  };

  const casual = getCatBalance("CASUAL");
  const sick = getCatBalance("SICK");
  const paid = getCatBalance("PAID");
  const pendingCount = leaveHistory.filter((l) => l.status === "PENDING").length;

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <EmployeeSidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <EmployeeHeader />
        <main className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto w-full">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">Leave Applications & Balances</h1>
              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                Karnataka Holiday Compliant
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Submit advance leave requests with automatic Karnataka State Government holiday & Sunday weekly off deductions.
            </p>
          </div>

          {/* Official Karnataka Government Holiday & Sunday Policy Notice */}
          <div className="bg-gradient-to-r from-indigo-50 via-sky-50 to-indigo-50 p-4 sm:p-5 rounded-2xl border border-indigo-200/80 text-xs text-slate-700 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-lg">🏛️</span>
                <span className="font-bold text-slate-900 text-sm">
                  Automatic Karnataka Government Holidays & Sundays Policy
                </span>
              </div>
              <button
                onClick={() => setShowHolidaysList(!showHolidaysList)}
                className="text-[11px] font-semibold text-brand-600 hover:text-brand-700 flex items-center gap-1 bg-white px-3 py-1.5 rounded-xl border border-indigo-200 shadow-sm"
              >
                <span>{showHolidaysList ? "Hide Holiday List" : "View 2026 Karnataka Holidays"}</span>
                {showHolidaysList ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>
            <p className="text-slate-600 leading-relaxed text-[11px]">
              All <strong>Karnataka State Government Gazetted Public Holidays</strong> and <strong>all Sundays</strong> are automatically marked as <strong>Leave/Holiday</strong> in the attendance system. Employees are <strong>not required to apply for leave</strong> on these days, and multi-day leave applications automatically exclude holidays and Sundays from leave balance deductions.
            </p>

            {/* Collapsible Karnataka Holidays Table */}
            {showHolidaysList && (
              <div className="pt-3 border-t border-indigo-100">
                <h4 className="font-bold text-slate-800 text-xs mb-2">
                  Official Karnataka State Government General Holidays (2026)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-64 overflow-y-auto pr-1">
                  {allHolidays2026.map((h) => (
                    <div
                      key={h.date}
                      className="p-2.5 bg-white rounded-xl border border-slate-200/80 text-[11px] flex items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-bold text-slate-800">{h.name}</span>
                        <p className="text-slate-400 font-mono text-[10px] mt-0.5">
                          {h.date} • {h.dayOfWeek}
                        </p>
                      </div>
                      <span className="text-[9px] font-bold bg-indigo-50 text-brand-700 px-2 py-0.5 rounded-md border border-indigo-200 whitespace-nowrap">
                        Auto-Credited
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Leave Balances Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <span className="text-xs font-semibold text-slate-500 uppercase">Casual Leave</span>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {casual.remaining} / {casual.allocated}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">{casual.used} days used this year</p>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <span className="text-xs font-semibold text-slate-500 uppercase">Sick Leave</span>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {sick.remaining} / {sick.allocated}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">{sick.used} day used this year</p>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <span className="text-xs font-semibold text-slate-500 uppercase">Earned Paid Leave</span>
              <p className="text-2xl font-bold text-emerald-700 mt-1">
                {paid.remaining} / {paid.allocated}
              </p>
              <p className="text-[11px] text-emerald-600 mt-1">
                {paid.remaining === paid.allocated ? "Full balance available" : `${paid.used} days used`}
              </p>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <span className="text-xs font-semibold text-slate-500 uppercase">Pending Approvals</span>
              <p className="text-2xl font-bold text-amber-600 mt-1">{pendingCount}</p>
              <p className="text-[11px] text-slate-400 mt-1">Under HR review</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Form */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Plus className="w-4 h-4 text-brand-600" />
                Apply for New Leave
              </h3>

              {submitted && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Leave request submitted! HR review initiated.</span>
                </div>
              )}

              {errorMessage && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 uppercase mb-1">Leave Category</label>
                  <select
                    value={leaveType}
                    onChange={(e) => setLeaveType(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  >
                    <option value="CASUAL">Casual Leave (12 Days/Year)</option>
                    <option value="SICK">Sick Leave (10 Days/Year)</option>
                    <option value="PAID">Earned Paid Leave (15 Days/Year)</option>
                    <option value="UNPAID">Unpaid Leave</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold text-slate-700 uppercase mb-1">Start Date</label>
                    <input
                      type="date"
                      required
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 uppercase mb-1">End Date</label>
                    <input
                      type="date"
                      required
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 font-mono"
                    />
                  </div>
                </div>

                {/* Real-time deduction breakdown */}
                {leaveCalc && (
                  <div
                    className={`p-3 rounded-xl border text-[11px] space-y-1 transition-all ${
                      leaveCalc.deductibleDays === 0
                        ? "bg-amber-50 border-amber-200 text-amber-900"
                        : leaveCalc.holidaysCount + leaveCalc.sundaysCount > 0
                        ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                        : "bg-slate-50 border-slate-200 text-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span>Total Span: {leaveCalc.totalCalendarDays} Day(s)</span>
                      <span className="text-brand-700 text-xs">
                        Net Deductible: {leaveCalc.deductibleDays} {leaveCalc.deductibleDays === 1 ? "Day" : "Days"}
                      </span>
                    </div>

                    {leaveCalc.holidaysCount + leaveCalc.sundaysCount > 0 && (
                      <p className="text-[10px] text-emerald-800 leading-normal">
                        ✨ <strong>{leaveCalc.holidaysCount} Karnataka Holiday(s)</strong> and{" "}
                        <strong>{leaveCalc.sundaysCount} Sunday(s)</strong> automatically excluded from leave deduction.
                      </p>
                    )}

                    {leaveCalc.deductibleDays === 0 && (
                      <p className="text-[10px] text-amber-800 font-semibold leading-normal">
                        ⚠️ These dates are already automatic Karnataka Government Holidays / Sunday Weekly Offs. No leave balance deduction is needed!
                      </p>
                    )}
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-slate-700 uppercase mb-1">Reason / Justification</label>
                  <textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Provide brief explanation for HR review..."
                    rows={3}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-xl shadow-md transition flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Submitting Request...</span>
                    </>
                  ) : (
                    <span>Submit Leave Request</span>
                  )}
                </button>
              </form>
            </div>

            {/* History Table */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Leave Application History</h3>
                <span className="text-[11px] text-slate-400 font-mono">{leaveHistory.length} total entries</span>
              </div>

              {fetching ? (
                <div className="p-8 text-center text-slate-400 flex items-center justify-center gap-2 text-xs">
                  <Loader2 className="w-4 h-4 animate-spin text-brand-600" />
                  <span>Loading leave records from database...</span>
                </div>
              ) : leaveHistory.length === 0 ? (
                <div className="p-8 text-center text-slate-400 text-xs border border-dashed border-slate-200 rounded-xl">
                  No leave applications submitted yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {leaveHistory.map((l) => (
                    <div
                      key={l.id}
                      className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-4 text-xs hover:border-slate-300 transition"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">{l.leave_type_name || l.category_code}</span>
                          <span className="text-[10px] text-slate-400 font-mono">({l.id})</span>
                        </div>
                        <p className="text-slate-600 mt-0.5 font-medium">
                          {l.start_date} to {l.end_date} ({l.total_days} {l.total_days === 1 ? "Day" : "Days"})
                        </p>
                        <p className="text-slate-500 italic mt-0.5">&ldquo;{l.reason}&rdquo;</p>
                      </div>

                      <div className="text-right shrink-0">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            l.status === "APPROVED"
                              ? "bg-emerald-100 text-emerald-800"
                              : l.status === "REJECTED"
                              ? "bg-rose-100 text-rose-800"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {l.status}
                        </span>
                        <p className="text-[10px] text-slate-400 mt-1">{l.reviewer_name || "Pending Review"}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
