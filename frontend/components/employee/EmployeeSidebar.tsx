"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import { performLogout } from "@/lib/attendanceStorage";
import {
  LayoutDashboard,
  Bot,
  CalendarCheck,
  CalendarDays,
  User,
  LogOut,
} from "lucide-react";

export default function EmployeeSidebar() {
  const pathname = usePathname();
  const router = useRouter();

  const [userName, setUserName] = useState("Employee User");
  const [userPos, setUserPos] = useState("Software Engineer");
  const [userCode, setUserCode] = useState("TT-7821");
  const [userAvatar, setUserAvatar] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem("attendflow_user");
      if (stored) {
        try {
          const u = JSON.parse(stored);
          if (u.name) setUserName(u.name);
          if (u.position) setUserPos(u.position);
          if (u.employeeId) setUserCode(u.employeeId);
          if (u.avatar) setUserAvatar(u.avatar);
        } catch (e) {
          console.error(e);
        }
      }
    }
  }, []);

  const handleLogout = async () => {
    await performLogout("/login?logged_out=true");
  };

  const navItems = [
    { label: "Overview", href: "/employee/dashboard", icon: LayoutDashboard },
    { label: "AI Attendance Chat", href: "/chatbot", icon: Bot, highlight: true },
    { label: "My Attendance", href: "/employee/attendance", icon: CalendarCheck },
    { label: "Leave Requests", href: "/employee/leave", icon: CalendarDays },
    { label: "My Profile", href: "/employee/profile", icon: User },
  ];

  return (
    <aside className="hidden lg:flex w-64 bg-white border-r border-slate-200 min-h-screen flex-col justify-between shrink-0">
      <div>
        {/* Brand header with Official TRIVIK TECHNOLOGIES Logo */}
        <div className="p-4 border-b border-slate-100 flex flex-col items-center">
          <Link href="/employee/dashboard" className="w-full flex flex-col items-center group">
            <div className="bg-slate-50 p-2 rounded-xl border border-slate-200/80 w-full flex justify-center">
              <Image
                src="/trivik-logo.png"
                alt="TRIVIK TECHNOLOGIES Logo"
                width={175}
                height={55}
                priority
                className="object-contain"
              />
            </div>
            <span className="text-[10px] font-bold text-brand-600 uppercase tracking-widest mt-1.5 bg-brand-50 border border-brand-200 px-2.5 py-0.5 rounded-full">
              Attendance Portal
            </span>
          </Link>
        </div>

        {/* Navigation list */}
        <nav className="p-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.label}
                href={item.href}
                className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                  isActive
                    ? "bg-brand-600 text-white shadow-sm shadow-brand-500/20"
                    : item.highlight
                    ? "bg-indigo-50 text-brand-700 hover:bg-indigo-100"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Icon className={`w-4 h-4 ${isActive ? "text-white" : item.highlight ? "text-brand-600" : "text-slate-400"}`} />
                  <span>{item.label}</span>
                </div>
                {item.highlight && !isActive && (
                  <span className="w-2 h-2 rounded-full bg-brand-600 animate-pulse" />
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* User profile footer & logout */}
      <div className="p-4 border-t border-slate-100 space-y-3">
        <div className="flex items-center gap-3 p-2 rounded-xl bg-slate-50 border border-slate-200/80">
          {userAvatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={userAvatar}
              alt={userName}
              className="w-9 h-9 rounded-full object-cover border border-slate-300 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-brand-500 to-indigo-600 flex items-center justify-center text-white font-bold text-xs uppercase shrink-0">
              {userName.substring(0, 2)}
            </div>
          )}
          <div className="overflow-hidden">
            <p className="text-xs font-bold text-slate-800 truncate">{userName}</p>
            <p className="text-[10px] text-slate-500 truncate">{userPos} • {userCode}</p>
          </div>
        </div>

        <button
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl transition"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </aside>
  );
}
