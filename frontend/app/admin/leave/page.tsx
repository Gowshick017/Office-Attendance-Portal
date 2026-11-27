"use client";

import { useState, useEffect } from "react";
import AdminSidebar from "@/components/admin/AdminSidebar";
import AdminHeader from "@/components/admin/AdminHeader";
import { CalendarDays, CheckCircle2, XCircle, Search, Filter, Loader2, AlertCircle } from "lucide-react";

interface AdminLeaveRequest {
  id: string;
  employee_id: string;
  employee_name: string;
  employeeEmail?: string;
  department?: string;
  leave_type_name: string;
  category_code: string;
  start_date: string;
  end_date: string;
  total_days: number;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewer_name?: string;
  applied_at: string;
}

export default function AdminLeaveManagementPage() {
  const [leaves, setLeaves] = useState<AdminLeaveRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [notification, setNotification] = useState<string | null>(null);

  const fetchLeaveRequests = async () => {
    try {
      setLoading(true);
      const token = typeof window !== "undefined" ? localStorage.getItem("trivik_auth_token") : null;
      const headers: HeadersInit = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch("/api/leave?all=true", { headers });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.requests)) {
          setLeaves(data.requests);
        }
      }
    } catch (err) {
      console.error("Failed to load workforce leave requests:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeaveRequests();
  }, []);

  const handleUpdate = async (id: string, newStatus: "APPROVED" | "REJECTED") => {
    try {
      setActionLoadingId(id);
      const token = typeof window !== "undefined" ? localStorage.getItem("trivik_auth_token") : null;
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch("/api/leave", {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          requestId: id,
          status: newStatus,
          remarks: `${newStatus === "APPROVED" ? "Approved" : "Rejected"} via HR Admin Portal`,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update leave request.");
      }

      setNotification(`Leave request ${id} successfully marked as ${newStatus}.`);
      setTimeout(() => setNotification(null), 4000);
      await fetchLeaveRequests();
    } catch (err: any) {
      alert(err.message || "Failed to update leave status.");
    } finally {
      setActionLoadingId(null);
    }
  };

  const filtered = leaves.filter((l) => (statusFilter === "ALL" ? true : l.status === statusFilter));

  const pendingCount = leaves.filter((l) => l.status === "PENDING").length;
  const approvedCount = leaves.filter((l) => l.status === "APPROVED").length;
  const rejectedCount = leaves.filter((l) => l.status === "REJECTED").length;

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <AdminSidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <AdminHeader />
        <main className="p-6 sm:p-8 space-y-6 max-w-7xl mx-auto w-full">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">Workforce Leave Management</h1>
              <p className="text-xs text-slate-500 mt-0.5">Authorize or decline employee casual, sick, and earned leave applications directly in attendflow.db.</p>
            </div>

            {/* Quick KPI pills */}
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-xl bg-amber-100 text-amber-900 text-xs font-bold border border-amber-200">
                {pendingCount} Pending
              </span>
              <span className="px-3 py-1 rounded-xl bg-emerald-100 text-emerald-900 text-xs font-bold border border-emerald-200">
                {approvedCount} Approved
              </span>
              <span className="px-3 py-1 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold border border-slate-200">
                {rejectedCount} Rejected
              </span>
            </div>
          </div>

          {notification && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{notification}</span>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
            {/* Filter toolbar */}
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-slate-500 flex items-center gap-1">
                  <Filter className="w-3.5 h-3.5" /> Filter Status:
                </span>
                {["ALL", "PENDING", "APPROVED", "REJECTED"].map((st) => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                      statusFilter === st
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              <span className="text-xs text-slate-400 font-mono">
                Showing {filtered.length} of {leaves.length} records
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-semibold border-y border-slate-200">
                  <tr>
                    <th className="py-3 px-3">Request ID</th>
                    <th className="py-3 px-3">Employee</th>
                    <th className="py-3 px-3">Department</th>
                    <th className="py-3 px-3">Leave Type</th>
                    <th className="py-3 px-3">Requested Dates</th>
                    <th className="py-3 px-3">Reason</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        <div className="inline-flex items-center gap-2">
                          <Loader2 className="w-4 h-4 animate-spin text-slate-600" />
                          <span>Loading leave requests from database...</span>
                        </div>
                      </td>
                    </tr>
                  ) : filtered.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        No leave applications match the selected filter.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((l) => (
                      <tr key={l.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3.5 px-3 font-mono font-bold text-slate-800">{l.id}</td>
                        <td className="py-3.5 px-3 font-semibold text-slate-900">
                          <div>{l.employee_name}</div>
                          <div className="text-[10px] text-slate-400 font-mono">{l.employee_id}</div>
                        </td>
                        <td className="py-3.5 px-3">{l.department || "Engineering"}</td>
                        <td className="py-3.5 px-3 font-medium text-slate-800">{l.leave_type_name || l.category_code}</td>
                        <td className="py-3.5 px-3 font-medium">
                          {l.start_date} to {l.end_date}
                          <span className="block text-[10px] text-slate-400">({l.total_days} {l.total_days === 1 ? "Day" : "Days"})</span>
                        </td>
                        <td className="py-3.5 px-3 italic text-slate-500 max-w-xs truncate">&ldquo;{l.reason}&rdquo;</td>
                        <td className="py-3.5 px-3">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              l.status === "APPROVED"
                                ? "bg-emerald-100 text-emerald-800"
                                : l.status === "REJECTED"
                                ? "bg-rose-100 text-rose-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {l.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-right">
                          {l.status === "PENDING" ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                disabled={actionLoadingId === l.id}
                                onClick={() => handleUpdate(l.id, "APPROVED")}
                                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg transition disabled:opacity-50 flex items-center gap-1 cursor-pointer"
                              >
                                {actionLoadingId === l.id ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                                <span>Approve</span>
                              </button>
                              <button
                                disabled={actionLoadingId === l.id}
                                onClick={() => handleUpdate(l.id, "REJECTED")}
                                className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded-lg transition disabled:opacity-50 cursor-pointer"
                              >
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-slate-400 font-medium">
                              {l.reviewer_name || "Decided"}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
