"use client";

import { useEffect, useState, useRef } from "react";
import Image from "next/image";
import AttendancePortal from "@/components/attendance-portal";
import { Loader2, Laptop, ShieldCheck, UserPlus, LogIn, CheckCircle2, ArrowRight } from "lucide-react";
import { setCurrentUser } from "@/lib/attendanceStorage";

export default function RootPage() {
  const [checkingSession, setCheckingSession] = useState(true);
  const [sessionStatus, setSessionStatus] = useState("Checking active biometric session...");
  const [identifiedUser, setIdentifiedUser] = useState<any | null>(null);
  const [initialPortalTab, setInitialPortalTab] = useState<"login" | "signup" | "admin">("login");
  const hasNavigatedRef = useRef(false);

  const navigateToDashboard = (user: any, token?: string) => {
    if (hasNavigatedRef.current) return;
    hasNavigatedRef.current = true;
    try {
      if (user && token) {
        setCurrentUser(user, token);
      } else if (user) {
        setCurrentUser(user);
      }
    } catch {}
    if (typeof window !== "undefined") {
      const target =
        user?.role === "ADMIN"
          ? "/admin/dashboard"
          : `/employee/dashboard?emp=${encodeURIComponent(user?.employeeId || "")}`;
      window.location.replace(target);
    }
  };

  const handleNavigateToSignup = () => {
    hasNavigatedRef.current = true;
    setInitialPortalTab("signup");
    setCheckingSession(false);
  };

  const handleNavigateToLogin = () => {
    hasNavigatedRef.current = true;
    setInitialPortalTab("login");
    setCheckingSession(false);
  };

  useEffect(() => {
    if (typeof window === "undefined") return;

    // 1. Check URL parameters (?logged_out=true, ?signup=true or ?login=true)
    const urlParams = new URLSearchParams(window.location.search);
    const isLoggedOut = urlParams.get("logged_out") === "true";
    const justSignedOut = sessionStorage.getItem("trivik_just_signed_out") === "true";

    if (isLoggedOut || justSignedOut) {
      hasNavigatedRef.current = true;
      sessionStorage.removeItem("trivik_just_signed_out");
      try {
        localStorage.removeItem("attendflow_user");
        localStorage.removeItem("trivik_auth_token");
      } catch {}
      setInitialPortalTab("login");
      setCheckingSession(false);
      return;
    }

    if (urlParams.get("signup") === "true") {
      hasNavigatedRef.current = true;
      setInitialPortalTab("signup");
      setCheckingSession(false);
      return;
    }
    if (urlParams.get("login") === "true") {
      hasNavigatedRef.current = true;
      setInitialPortalTab("login");
      setCheckingSession(false);
      return;
    }

    // 2. Authoritative server-side check (active biometric session from laptop startup or login)
    let isMounted = true;

    async function verifyServerSession() {
      try {
        const token = localStorage.getItem("trivik_auth_token");
        const headers: HeadersInit = {};
        if (token) headers["Authorization"] = `Bearer ${token}`;

        const res = await fetch("/api/auth/active-session", {
          headers,
          credentials: "include",
        });

        if (!isMounted) return;

        if (res.ok) {
          const data = await res.json();
          if (data && data.authenticated && data.employee) {
            setIdentifiedUser(data.employee);
            setSessionStatus(`Biometric Verified: Welcome, ${data.employee.name} (${data.employee.employeeId})! Loading your personal dashboard...`);
            navigateToDashboard(data.employee, data.token);
            return;
          }
        }

        // If server reports no active session, clear stale client credentials
        try {
          localStorage.removeItem("attendflow_user");
          localStorage.removeItem("trivik_auth_token");
        } catch {}
      } catch (err: any) {
        // Fallback for offline mode only if server is unreachable
        try {
          const storedUser = localStorage.getItem("attendflow_user");
          const storedToken = localStorage.getItem("trivik_auth_token");
          if (storedUser) {
            const parsed = JSON.parse(storedUser);
            if (parsed && parsed.email && parsed.email !== "employee@triviktech.internal") {
              setIdentifiedUser(parsed);
              setSessionStatus(`Welcome back, ${parsed.name}! Loading dashboard...`);
              navigateToDashboard(parsed, storedToken || undefined);
              return;
            }
          }
        } catch {}
      }

      if (isMounted && !hasNavigatedRef.current) {
        setCheckingSession(false);
      }
    }

    verifyServerSession();

    return () => {
      isMounted = false;
    };
  }, []);

  // Responsive Loading / Splash Screen
  if (checkingSession) {
    return (
      <div className="min-h-screen bg-[#070b14] flex flex-col items-center justify-center p-4 text-white selection:bg-cyan-500 selection:text-black">
        <div className="fixed inset-0 pointer-events-none overflow-hidden -z-10">
          <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[600px] h-[350px] bg-gradient-to-b from-cyan-500/15 via-blue-600/10 to-transparent blur-3xl rounded-full" />
        </div>

        <div className="max-w-md w-full bg-slate-900/80 border border-slate-800 rounded-3xl p-8 shadow-2xl backdrop-blur-xl flex flex-col items-center text-center space-y-5 relative z-10">
          <div className="bg-slate-950/80 p-3 px-5 rounded-2xl border border-slate-800 shadow-md">
            <Image
              src="/trivik-logo.png"
              alt="TRIVIK TECHNOLOGIES"
              width={220}
              height={60}
              priority
              className="object-contain"
            />
          </div>

          <div className="relative">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center text-white shadow-xl shadow-cyan-500/25">
              <Laptop className="w-7 h-7 text-white" />
            </div>
            <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-emerald-500 border-2 border-slate-900 flex items-center justify-center">
              <span className="w-2 h-2 rounded-full bg-white animate-ping" />
            </div>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-white flex items-center justify-center gap-2">
              <span>TRIVIK ATTENDANCE PORTAL</span>
            </h2>
            <p className="text-xs text-slate-400">
              {sessionStatus}
            </p>
          </div>

          {identifiedUser ? (
            <div className="w-full space-y-3">
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Identified: {identifiedUser.name} ({identifiedUser.employeeId || "Verified"})</span>
              </div>
              <button
                type="button"
                onClick={() => navigateToDashboard(identifiedUser)}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-cyan-500/25 active:scale-95 transition-all"
              >
                <span>Open Employee Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-950/90 border border-cyan-500/30 text-cyan-300 text-xs font-medium">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Checking Biometric Session...</span>
            </div>
          )}

          <div className="pt-3 border-t border-slate-800/80 w-full flex items-center justify-between text-[11px] text-slate-500">
            <span className="flex items-center gap-1.5 text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>Zero-Touch Laptop Attendance</span>
            </span>

            <div className="flex items-center gap-2 relative z-20">
              <button
                type="button"
                onClick={handleNavigateToSignup}
                className="px-3 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-300 hover:text-white font-semibold text-xs transition-all flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95"
              >
                <UserPlus className="w-3.5 h-3.5 text-cyan-400" />
                <span>Sign Up</span>
              </button>
              <button
                type="button"
                onClick={handleNavigateToLogin}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 hover:text-white font-semibold text-xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 text-cyan-400" />
                <span>Login</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return <AttendancePortal initialTab={initialPortalTab} />;
}
