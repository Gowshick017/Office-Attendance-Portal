"use client";

import { useState } from "react";
import AdminSidebar from "@/components/admin/AdminSidebar";
import AdminHeader from "@/components/admin/AdminHeader";
import { FileSpreadsheet, Download, Calendar, Filter, CheckCircle2, Loader2, FileCode, Printer } from "lucide-react";

export default function AdminReportsPage() {
  const [downloadSuccess, setDownloadSuccess] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);

  const triggerExport = async (format: string) => {
    try {
      setDownloading(format);
      const token = typeof window !== "undefined" ? localStorage.getItem("trivik_auth_token") : null;

      if (format === "pdf") {
        // Open printable audit report in new tab
        const url = `/api/reports/export?format=pdf${token ? `&auth_token=${encodeURIComponent(token)}` : ""}`;
        window.open(url, "_blank");
        setDownloadSuccess(`Compliance audit document opened in new tab for printing / PDF export.`);
        setTimeout(() => setDownloadSuccess(null), 5000);
        return;
      }

      const headers: HeadersInit = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(`/api/reports/export?format=${format}`, { headers });
      if (!res.ok) {
        throw new Error("Export download failed. Please verify admin privileges.");
      }

      const blob = await res.blob();
      const disposition = res.headers.get("content-disposition");
      let filename = `TRIVIK_Attendance_Report.${format}`;
      if (disposition && disposition.includes("filename=")) {
        const matches = disposition.match(/filename="?([^"]+)"?/);
        if (matches && matches[1]) filename = matches[1];
      }

      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.setAttribute("download", filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);

      setDownloadSuccess(`Successfully exported and downloaded ${filename}`);
      setTimeout(() => setDownloadSuccess(null), 4000);
    } catch (err: any) {
      alert(err?.message || "Failed to download export report.");
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <AdminSidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <AdminHeader />
        <main className="p-6 sm:p-8 space-y-6 max-w-7xl mx-auto w-full">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Attendance & Compliance Reports</h1>
            <p className="text-xs text-slate-500 mt-0.5">Generate auditor-ready reports for payroll reconciliation and labor compliance.</p>
          </div>

          {downloadSuccess && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{downloadSuccess}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                CSV
              </div>
              <h3 className="text-sm font-bold text-slate-900">Raw Timesheet Dump (CSV)</h3>
              <p className="text-xs text-slate-500">Every check-in, check-out, gross hour, and late delta for spreadsheet payroll import.</p>
              <button
                onClick={() => triggerExport("csv")}
                disabled={downloading !== null}
                className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5"
              >
                {downloading === "csv" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                Export CSV
              </button>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold">
                XLSX
              </div>
              <h3 className="text-sm font-bold text-slate-900">Excel Workbook (XLSX)</h3>
              <p className="text-xs text-slate-500">Structured tabular workbook with UTF-8 BOM, department columns, and audit tokens.</p>
              <button
                onClick={() => triggerExport("xlsx")}
                disabled={downloading !== null}
                className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5"
              >
                {downloading === "xlsx" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                Export XLSX
              </button>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center font-bold">
                PDF
              </div>
              <h3 className="text-sm font-bold text-slate-900">Compliance Audit Summary (PDF)</h3>
              <p className="text-xs text-slate-500">Official HR attendance audit certificate with punctuality metrics and signature blocks.</p>
              <button
                onClick={() => triggerExport("pdf")}
                disabled={downloading !== null}
                className="w-full py-2.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5"
              >
                {downloading === "pdf" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Printer className="w-3.5 h-3.5" />
                )}
                Print / Save PDF
              </button>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center font-bold">
                JSON
              </div>
              <h3 className="text-sm font-bold text-slate-900">Audit Ledger Feed (JSON)</h3>
              <p className="text-xs text-slate-500">Machine-readable JSON data stream formatted for enterprise SIEM or compliance archivists.</p>
              <button
                onClick={() => triggerExport("json")}
                disabled={downloading !== null}
                className="w-full py-2.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5"
              >
                {downloading === "json" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileCode className="w-3.5 h-3.5" />
                )}
                Export JSON
              </button>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
