"use client";

import { useState, useEffect } from "react";
import AdminSidebar from "@/components/admin/AdminSidebar";
import AdminHeader from "@/components/admin/AdminHeader";
import { Sliders, Save, CheckCircle2, ShieldCheck, Clock, Bot, Loader2 } from "lucide-react";

export default function AdminSettingsPage() {
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("18:00");
  const [gracePeriod, setGracePeriod] = useState("10");
  const [standardHours, setStandardHours] = useState("8.0");
  const [lunchDeduction, setLunchDeduction] = useState("1.0");
  const [absenceCutoff, setAbsenceCutoff] = useState("11:30");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        setLoading(true);
        const token = typeof window !== "undefined" ? localStorage.getItem("trivik_auth_token") : null;
        const headers: HeadersInit = {};
        if (token) headers["Authorization"] = `Bearer ${token}`;

        const res = await fetch("/api/settings", { headers });
        if (res.ok) {
          const data = await res.json();
          if (data.settings) {
            if (data.settings.startTime) setStartTime(data.settings.startTime);
            if (data.settings.endTime) setEndTime(data.settings.endTime);
            if (data.settings.gracePeriod) setGracePeriod(data.settings.gracePeriod);
            if (data.settings.standardHours) setStandardHours(data.settings.standardHours);
            if (data.settings.lunchDeduction) setLunchDeduction(data.settings.lunchDeduction);
            if (data.settings.absenceCutoff) setAbsenceCutoff(data.settings.absenceCutoff);
          }
        }
      } catch (err) {
        console.error("Failed to load settings from server:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchSettings();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      setErrorMsg(null);
      const token = typeof window !== "undefined" ? localStorage.getItem("trivik_auth_token") : null;
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch("/api/settings", {
        method: "POST",
        headers,
        body: JSON.stringify({
          startTime,
          endTime,
          gracePeriod,
          standardHours,
          lunchDeduction,
          absenceCutoff,
        }),
      });

      if (res.ok) {
        setSaved(true);
        setTimeout(() => setSaved(false), 4000);
      } else {
        const err = await res.json();
        setErrorMsg(err.error || "Failed to persist policy configurations.");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "An unexpected error occurred saving settings.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <AdminSidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <AdminHeader />
        <main className="p-6 sm:p-8 space-y-6 max-w-4xl mx-auto w-full">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">Attendance Policy Configuration</h1>
              {loading && <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">Define office schedules, grace periods, and automated sweeper thresholds saved directly in SQLite.</p>
          </div>

          {saved && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Policy parameters updated successfully! Subsequent check-ins and audits will use the new thresholds.</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-800">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="block font-semibold text-slate-700 uppercase mb-1">Office Shift Start Time</label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-slate-50 font-mono"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 uppercase mb-1">Office Shift End Time</label>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-slate-50 font-mono"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 uppercase mb-1">Grace Period (Minutes)</label>
                <input
                  type="number"
                  value={gracePeriod}
                  onChange={(e) => setGracePeriod(e.target.value)}
                  min="0"
                  max="60"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-slate-50 font-mono"
                  required
                />
                <span className="text-[11px] text-slate-400 mt-1 block">Arrivals past {startTime} + {gracePeriod}m marked as Late</span>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 uppercase mb-1">Standard Net Working Hours</label>
                <input
                  type="number"
                  step="0.5"
                  value={standardHours}
                  onChange={(e) => setStandardHours(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-slate-50 font-mono"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 uppercase mb-1">Lunch Break Deduction (Hours)</label>
                <input
                  type="number"
                  step="0.5"
                  value={lunchDeduction}
                  onChange={(e) => setLunchDeduction(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-slate-50 font-mono"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 uppercase mb-1">Daily Automated Absence Sweeper</label>
                <input
                  type="time"
                  value={absenceCutoff}
                  onChange={(e) => setAbsenceCutoff(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-slate-50 font-mono"
                  required
                />
                <span className="text-[11px] text-slate-400 mt-1 block">Scheduled sweeper trigger cutoff time</span>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex justify-end">
              <button
                type="submit"
                disabled={saving || loading}
                className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold rounded-xl shadow-md transition flex items-center gap-2"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save Policy Configurations
              </button>
            </div>
          </form>
        </main>
      </div>
    </div>
  );
}
