"use client";

import { useState, useEffect } from "react";
import AdminSidebar from "@/components/admin/AdminSidebar";
import AdminHeader from "@/components/admin/AdminHeader";
import { Download, Filter, Search, Calendar, Loader2, CheckCircle2 } from "lucide-react";

interface LiveAttendanceRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeEmail: string;
  department: string;
  date: string;
  displayDate: string;
  checkInTime: string;
  checkOutTime: string | null;
  grossHours: string;
  netHours: string;
  workLocation?: string;
  distanceFromOfficeMeters?: number | null;
  geofenceStatus?: string;
  status: string;
  markedBy: string;
  token: string;
}

export default function AdminAttendanceMonitoringPage() {
  const [records, setRecords] = useState<LiveAttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("ALL");
  const [locationFilter, setLocationFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [downloading, setDownloading] = useState(false);

  const fetchAttendance = async () => {
    try {
      setLoading(true);
      const token = typeof window !== "undefined" ? localStorage.getItem("trivik_auth_token") : null;
      const headers: HeadersInit = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch("/api/attendance?all=true", { headers });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.records)) {
          setRecords(data.records);
        }
      }
    } catch (err) {
      console.error("Failed to fetch live attendance records:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAttendance();
  }, []);

  const handleDownloadLedger = () => {
    setDownloading(true);
    // Direct browser file download
    window.location.href = "/api/reports/export?format=csv";
    setTimeout(() => setDownloading(false), 2000);
  };

  const filtered = records.filter((r) => {
    const matchesSearch =
      r.employeeName.toLowerCase().includes(search.toLowerCase()) ||
      r.employeeId.toLowerCase().includes(search.toLowerCase()) ||
      r.employeeEmail.toLowerCase().includes(search.toLowerCase());

    const matchesDept = departmentFilter === "ALL" || (r.department && r.department.toLowerCase() === departmentFilter.toLowerCase());
    const matchesStatus = statusFilter === "ALL" || r.status === statusFilter;
    const matchesLocation = locationFilter === "ALL" || (r.workLocation || "LOCATION_NOT_VERIFIED") === locationFilter;

    return matchesSearch && matchesDept && matchesStatus && matchesLocation;
  });

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <AdminSidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <AdminHeader />
        <main className="p-6 sm:p-8 space-y-6 max-w-7xl mx-auto w-full">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">Live Attendance Monitoring & Records</h1>
              <p className="text-xs text-slate-500 mt-0.5">Authoritative attendance ledger with cryptographic verification tokens from attendflow.db.</p>
            </div>
            <button
              onClick={handleDownloadLedger}
              disabled={downloading}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold shadow-sm transition flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span>Download Audit Ledger (CSV)</span>
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
            {/* Filter toolbar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3 w-full max-w-sm">
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by employee name or ID..."
                  className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="flex items-center gap-3 flex-wrap text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-400">Department:</span>
                  <select
                    value={departmentFilter}
                    onChange={(e) => setDepartmentFilter(e.target.value)}
                    className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700"
                  >
                    <option value="ALL">All Departments</option>
                    <option value="Software Engineering">Software Engineering</option>
                    <option value="Product Design">Product Design</option>
                    <option value="Human Resources">Human Resources</option>
                    <option value="AI Research">AI Research</option>
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-slate-400">Work Location:</span>
                  <select
                    value={locationFilter}
                    onChange={(e) => setLocationFilter(e.target.value)}
                    className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700"
                  >
                    <option value="ALL">All Locations</option>
                    <option value="WFO">🏢 Work From Office (WFO)</option>
                    <option value="WFH">🏠 Work From Home (WFH)</option>
                    <option value="LOCATION_UNAVAILABLE">📍 Location Unavailable</option>
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-slate-400">Status:</span>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="On-Time">On-Time</option>
                    <option value="Late Arrival">Late Arrival</option>
                    <option value="Half-Day">Half-Day</option>
                    <option value="Holiday">Leave / Holiday</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-semibold border-y border-slate-200">
                  <tr>
                    <th className="py-3 px-3">Employee ID</th>
                    <th className="py-3 px-3">Employee Name</th>
                    <th className="py-3 px-3">Department</th>
                    <th className="py-3 px-3">Date</th>
                    <th className="py-3 px-3">Check-In</th>
                    <th className="py-3 px-3">Check-Out</th>
                    <th className="py-3 px-3">Gross Duration</th>
                    <th className="py-3 px-3">Work Location</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3">Verification Token</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {loading ? (
                    <tr>
                      <td colSpan={10} className="py-8 text-center text-slate-400">
                        <div className="inline-flex items-center gap-2">
                          <Loader2 className="w-4 h-4 animate-spin text-slate-600" />
                          <span>Loading attendance logs from SQLite attendflow.db...</span>
                        </div>
                      </td>
                    </tr>
                  ) : filtered.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-8 text-center text-slate-400">
                        No attendance logs match the current search filters.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3.5 px-3 font-mono font-bold text-slate-800">{r.employeeId}</td>
                        <td className="py-3.5 px-3 font-semibold text-slate-900">
                          <div>{r.employeeName}</div>
                          <div className="text-[10px] text-slate-400 font-mono">{r.employeeEmail}</div>
                        </td>
                        <td className="py-3.5 px-3">{r.department || "Engineering"}</td>
                        <td className="py-3.5 px-3 font-medium text-slate-600">{r.displayDate || r.date}</td>
                        <td className="py-3.5 px-3 font-mono font-bold text-slate-900">{r.checkInTime}</td>
                        <td className="py-3.5 px-3 font-mono text-slate-600">{r.checkOutTime || "--"}</td>
                        <td className="py-3.5 px-3">{r.grossHours}</td>
                        <td className="py-3.5 px-3">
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
                                ? `Inside Brigade Rubix Geofence (${r.distanceFromOfficeMeters ? `${r.distanceFromOfficeMeters}m` : "Office"})`
                                : r.workLocation === "WFH"
                                ? `Outside Office Geofence (${r.distanceFromOfficeMeters ? `${r.distanceFromOfficeMeters >= 1000 ? `${(r.distanceFromOfficeMeters / 1000).toFixed(2)} km` : `${r.distanceFromOfficeMeters}m`} from Brigade Rubix` : "Remote"})`
                                : "Location Not Verified (GPS unavailable or accuracy insufficient)"
                            }
                          >
                            {r.workLocation === "WFO" ? "🏢 WFO" : r.workLocation === "WFH" ? "🏠 WFH" : "📍 Not Verified"}
                          </span>
                          {r.distanceFromOfficeMeters !== undefined && r.distanceFromOfficeMeters !== null && (
                            <span className="text-[10px] text-slate-400 block font-mono">
                              {r.distanceFromOfficeMeters >= 1000 ? `${(r.distanceFromOfficeMeters / 1000).toFixed(2)} km` : `${r.distanceFromOfficeMeters}m`}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 font-semibold">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] ${
                              r.status === "Holiday"
                                ? "bg-indigo-100 text-indigo-800 font-bold"
                                : r.status === "On-Time"
                                ? "bg-emerald-100 text-emerald-800 font-bold"
                                : r.status === "Half-Day"
                                ? "bg-orange-100 text-orange-800 font-bold"
                                : r.status.includes("Late")
                                ? "bg-amber-100 text-amber-800 font-bold"
                                : "bg-slate-100 text-slate-800"
                            }`}
                          >
                            {r.status === "Holiday" ? "🎉 Leave / Holiday" : r.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 font-mono text-[10px] text-slate-400">{r.token}</td>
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
