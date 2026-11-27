"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { performLogout } from "@/lib/attendanceStorage";
import HeaderCalendarPopover from "@/components/common/HeaderCalendarPopover";
import {
  Bell,
  Clock,
  Calendar,
  Menu,
  X,
  LayoutDashboard,
  Bot,
  CalendarCheck,
  CalendarDays,
  User,
  LogOut,
  Sparkles,
} from "lucide-react";

export default function EmployeeHeader() {
  const pathname = usePathname();
  const router = useRouter();

  const [currentDate, setCurrentDate] = useState("");
  const [currentTime, setCurrentTime] = useState("");
  const [userName, setUserName] = useState("Employee");
  const [userPos, setUserPos] = useState("Software Engineer");
  const [userCode, setUserCode] = useState("TT-7821");
  const [userAvatar, setUserAvatar] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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

    const updateDateTime = () => {
      const now = new Date();
      setCurrentDate(
        now.toLocaleDateString("en-US", {
          weekday: "short",
          month: "short",
          day: "numeric",
          year: "numeric",
        })
      );
      setCurrentTime(
        now.toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    };

    updateDateTime();
    const interval = setInterval(updateDateTime, 1000);
    return () => clearInterval(interval);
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
    <>
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4 sticky top-0 z-30">
        <div className="flex items-center gap-3">
          {/* Mobile Menu Hamburger (Visible on mobile/tablet < lg) */}
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="lg:hidden p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition"
            aria-label="Open navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          {/* Mobile Logo on small screens */}
          <Link href="/employee/dashboard" className="lg:hidden flex items-center">
            <Image
              src="/trivik-logo.png"
              alt="TRIVIK TECHNOLOGIES"
              width={110}
              height={34}
              priority
              className="object-contain"
            />
          </Link>

          {/* Desktop Greeting */}
          <div className="hidden sm:block">
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 truncate">
                Welcome, {userName}! 👋
              </h1>
              <span className="hidden md:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                TRIVIK Session Verified
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              {userPos} • ID: <strong className="text-slate-700">{userCode}</strong>
            </p>
          </div>
        </div>

        {/* Right header controls */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Real-time Clock Badge */}
          <div className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-[11px] sm:text-xs text-slate-700 font-mono">
            <Clock className="w-3.5 h-3.5 text-brand-600 shrink-0" />
            <span>{currentTime || "09:05:00 AM"}</span>
          </div>

          {/* Interactive Karnataka Holidays Calendar Date Badge (Opens on click/tap) */}
          <HeaderCalendarPopover />

          {/* Notifications Icon with Indicator */}
          <button
            className="relative p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition"
            aria-label="View notifications"
          >
            <Bell className="w-4 h-4" />
            <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-brand-600 ring-2 ring-white" />
          </button>

          {/* Employee Avatar Badge */}
          <Link href="/employee/profile" className="flex items-center gap-2 pl-1 group">
            {userAvatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={userAvatar}
                alt={userName}
                className="w-8 h-8 rounded-full object-cover border-2 border-brand-500 shadow-xs group-hover:scale-105 transition"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-brand-600 text-white font-bold text-xs flex items-center justify-center uppercase shadow-xs">
                {userName.substring(0, 2)}
              </div>
            )}
          </Link>
        </div>
      </header>

      {/* Responsive Mobile Drawer (< lg) */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm transition-opacity"
            onClick={() => setMobileMenuOpen(false)}
          />

          {/* Slide-over Content */}
          <div className="relative w-72 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col justify-between z-10 animate-slideRight">
            <div>
              {/* Header inside drawer */}
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <Image
                  src="/trivik-logo.png"
                  alt="TRIVIK TECHNOLOGIES"
                  width={130}
                  height={40}
                  priority
                  className="object-contain"
                />
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Navigation Links */}
              <nav className="p-3 space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = pathname === item.href;
                  return (
                    <Link
                      key={item.label}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition ${
                        isActive
                          ? "bg-brand-600 text-white shadow-sm"
                          : item.highlight
                          ? "bg-indigo-50 text-brand-700"
                          : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4" />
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

            {/* User Profile & Sign Out */}
            <div className="p-4 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center gap-2.5 p-2 rounded-xl bg-slate-50 border border-slate-200">
                {userAvatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={userAvatar}
                    alt={userName}
                    className="w-9 h-9 rounded-full object-cover border border-slate-300 shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-brand-600 text-white font-bold text-xs flex items-center justify-center uppercase shrink-0">
                    {userName.substring(0, 2)}
                  </div>
                )}
                <div className="overflow-hidden">
                  <p className="text-xs font-bold text-slate-800 truncate">{userName}</p>
                  <p className="text-[10px] text-slate-500 truncate">{userCode}</p>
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
          </div>
        </div>
      )}
    </>
  );
}
