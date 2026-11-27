"use client";

import { useEffect, useState } from "react";
import AttendancePortal from "@/components/attendance-portal";
import { setCurrentUser } from "@/lib/attendanceStorage";
import { Loader2 } from "lucide-react";

export default function LoginPage() {
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Check if user explicitly logged out - suppress automatic re-login
    const urlParams = new URLSearchParams(window.location.search);
    const isLoggedOut = urlParams.get("logged_out") === "true";
    const justSignedOut = sessionStorage.getItem("trivik_just_signed_out") === "true";

    if (isLoggedOut || justSignedOut) {
      sessionStorage.removeItem("trivik_just_signed_out");
      try {
        localStorage.removeItem("attendflow_user");
        localStorage.removeItem("trivik_auth_token");
      } catch {}
      setChecking(false);
      return;
    }

    // Check active biometric session with the server
    fetch("/api/auth/active-session", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.authenticated && data.employee) {
          setCurrentUser(data.employee, data.token);
          const target =
            data.employee.role === "ADMIN"
              ? "/admin/dashboard"
              : `/employee/dashboard?emp=${encodeURIComponent(data.employee.employeeId || "")}`;
          window.location.replace(target);
          return;
        }
        // Stale session cleared
        try {
          localStorage.removeItem("attendflow_user");
          localStorage.removeItem("trivik_auth_token");
        } catch {}
        setChecking(false);
      })
      .catch(() => {
        setChecking(false);
      });
  }, []);

  if (checking) {
    return (
      <div className="min-h-screen bg-[#070b14] flex flex-col items-center justify-center text-white">
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-slate-900 border border-slate-800 text-cyan-300 text-xs">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Verifying active attendance session...</span>
        </div>
      </div>
    );
  }

  return <AttendancePortal initialTab="login" />;
}
