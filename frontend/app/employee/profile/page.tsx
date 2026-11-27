"use client";

import { useState, useEffect } from "react";
import EmployeeSidebar from "@/components/employee/EmployeeSidebar";
import EmployeeHeader from "@/components/employee/EmployeeHeader";
import { User, ShieldCheck, Mail, Building2, Key, CheckCircle2 } from "lucide-react";
import { getCurrentUser } from "@/lib/attendanceStorage";

export default function EmployeeProfilePage() {
  const [profile, setProfile] = useState({
    name: "Employee",
    email: "employee@triviktech.com",
    position: "Software Engineer",
    department: "Software Engineering",
    employeeId: "TT-7821",
  });

  useEffect(() => {
    if (typeof window !== "undefined") {
      const u = getCurrentUser();
      setProfile(u);

      const token = localStorage.getItem("trivik_auth_token");
      const headers: HeadersInit = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      fetch("/api/auth/me", { headers, credentials: "include" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.user) {
            setProfile(data.user);
          }
        })
        .catch(() => {});
    }
  }, []);

  const initials = profile.name
    ? profile.name
        .split(" ")
        .filter(Boolean)
        .map((p) => p[0].toUpperCase())
        .slice(0, 2)
        .join("")
    : "EM";

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <EmployeeSidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <EmployeeHeader />
        <main className="p-6 sm:p-8 space-y-6 max-w-4xl mx-auto w-full">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Employee Profile & Credentials</h1>
            <p className="text-xs text-slate-500 mt-0.5">Verified company profile and security configuration.</p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
            <div className="flex items-center gap-4 pb-6 border-b border-slate-100">
              {(profile as any).avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={(profile as any).avatar}
                  alt={profile.name}
                  className="w-16 h-16 rounded-2xl object-cover border-2 border-brand-500 shadow-lg"
                />
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-cyan-600 to-blue-600 text-white font-black text-xl flex items-center justify-center shadow-lg">
                  {initials}
                </div>
              )}
              <div>
                <h2 className="text-lg font-bold text-slate-900">{profile.name}</h2>
                <p className="text-xs text-slate-500">{profile.position} • Full-Time</p>
                <div className="flex items-center gap-2 mt-1">
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                    Active Status
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-cyan-50 text-cyan-800 font-bold text-[10px] border border-cyan-200 font-mono">
                    ID: {profile.employeeId}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-400 uppercase font-semibold">Corporate Email</span>
                <p className="text-sm font-bold text-slate-800 mt-1 font-mono">{profile.email}</p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-400 uppercase font-semibold">Department</span>
                <p className="text-sm font-bold text-slate-800 mt-1">{profile.department}</p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-400 uppercase font-semibold">Assigned Office Shift</span>
                <p className="text-sm font-bold text-slate-800 mt-1">09:00 AM – 06:00 PM (10m Grace)</p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-400 uppercase font-semibold">Supervisor / Approver</span>
                <p className="text-sm font-bold text-slate-800 mt-1">Sarah Jenkins (HR Director)</p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
              <div>
                <p className="font-bold">Zero-Biometric Protected Identity</p>
                <p className="text-[11px] text-emerald-700 mt-0.5">
                  Your identity is authenticated strictly through Argon2id/Scrypt-hashed credentials and secure server session tokens. No facial or fingerprint biometrics are collected.
                </p>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
