"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { performLogout } from "@/lib/attendanceStorage";
import {
  LayoutDashboard,
  Users,
  Activity,
  History,
  CalendarDays,
  FileSpreadsheet,
  Cpu,
  Sliders,
  LogOut,
  Building2,
} from "lucide-react";

export default function AdminSidebar() {
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = async () => {
    await performLogout("/login/admin?logged_out=true");
  };

  const navItems = [
    { label: "Dashboard Overview", href: "/admin/dashboard", icon: LayoutDashboard },
    { label: "Employee Management", href: "/admin/employees", icon: Users },
    { label: "Attendance Monitoring", href: "/admin/attendance", icon: Activity, highlight: true },
    { label: "Attendance Records", href: "/admin/attendance", icon: History },
    { label: "Leave Management", href: "/admin/leave", icon: CalendarDays },
    { label: "Departments", href: "/admin/employees", icon: Building2 },
    { label: "Attendance Reports", href: "/admin/reports", icon: FileSpreadsheet },
    { label: "AI Agent Monitoring", href: "/admin/settings", icon: Cpu },
    { label: "Attendance Policies", href: "/admin/settings", icon: Sliders },
  ];

  return (
    <aside className="w-64 bg-slate-900 text-slate-300 min-h-screen flex flex-col justify-between shrink-0 border-r border-slate-800">
      <div>
        {/* Brand header */}
        <div className="p-4 border-b border-slate-800 flex flex-col items-center">
          <Link href="/admin/dashboard" className="w-full flex flex-col items-center group">
            <div className="bg-white p-2 rounded-xl border border-slate-700 w-full flex justify-center">
              <Image
                src="/trivik-logo.png"
                alt="TRIVIK TECHNOLOGIES Logo"
                width={175}
                height={55}
                priority
                className="object-contain"
              />
            </div>
            <span className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest mt-1.5 bg-indigo-950/80 border border-indigo-800 px-2.5 py-0.5 rounded-full">
              Admin Command
            </span>
          </Link>
        </div>

        {/* Navigation items */}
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
                    ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/30"
                    : "text-slate-400 hover:text-white hover:bg-slate-800/80"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Icon className={`w-4 h-4 ${isActive ? "text-white" : "text-slate-400"}`} />
                  <span>{item.label}</span>
                </div>
                {item.highlight && !isActive && (
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Admin user card & logout */}
      <div className="p-4 border-t border-slate-800 space-y-3">
        <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-800/60 border border-slate-700/60">
          <div className="w-9 h-9 rounded-full bg-indigo-500 flex items-center justify-center text-white font-bold text-xs">
            AD
          </div>
          <div className="overflow-hidden">
            <p className="text-xs font-bold text-white truncate">Administrator</p>
            <p className="text-[10px] text-slate-400 truncate">TRIVIK TECHNOLOGIES HR</p>
          </div>
        </div>

        <button
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-rose-400 hover:bg-rose-950/30 rounded-xl transition"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Exit Admin Portal</span>
        </button>
      </div>
    </aside>
  );
}
