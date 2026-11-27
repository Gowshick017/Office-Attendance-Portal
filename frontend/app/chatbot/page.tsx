"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  Send,
  Bot,
  User,
  Plus,
  Clock,
  CalendarCheck,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  CalendarDays,
  FileSpreadsheet,
  Settings,
  ArrowLeft,
  Loader2,
  ShieldCheck,
  History,
  Zap,
  ArrowRight,
  Menu,
  X,
} from "lucide-react";
import {
  getCurrentUser,
  getEmployeeTodayRecord,
  recordEmployeeCheckIn,
  recordEmployeeCheckOut,
  recordEmployeeHalfDayLogout,
  calculateEmployeeAttendanceStats,
  saveEmployeeLogs,
  getEmployeeAttendanceLogs,
} from "@/lib/attendanceStorage";
import { getClientLocation } from "@/lib/geolocation";
import { getHolidayDetails, getUpcomingKarnatakaHolidays, isHolidayOrSunday } from "@/lib/holidays";

interface Message {
  id: string;
  sender: "USER" | "AI";
  text: string;
  time: string;
  type?: "CONFIRMATION" | "WARNING" | "ERROR" | "STANDARD" | "HALF_DAY_CONFIRMATION";
  meta?: {
    action?: string;
    timestamp?: string;
    time?: string;
    status?: string;
    grossHours?: string;
    netHours?: string;
    token?: string;
    workLocation?: string;
  };
  showDashboardRedirect?: boolean;
  autoLogout?: boolean;
}

export default function ChatbotPage() {
  const router = useRouter();
  const [userName, setUserName] = useState("Employee");
  const [userEmail, setUserEmail] = useState("employee@triviktech.internal");
  const [userPos, setUserPos] = useState("Team Member");
  const [userCode, setUserCode] = useState("TT-7821");
  const [isCheckedInToday, setIsCheckedInToday] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  useEffect(() => {
    let name = "Employee";
    let email = "employee@triviktech.internal";
    let code = "TT-7821";
    let pos = "Team Member";

    if (typeof window !== "undefined") {
      const u = getCurrentUser();
      name = u.name;
      email = u.email;
      pos = u.position;
      code = u.employeeId;

      setUserName(name);
      setUserEmail(email);
      setUserPos(pos);
      setUserCode(code);

      // Also verify backend session and real live record from attendflow.db
      const token = localStorage.getItem("trivik_auth_token");
      const headers: HeadersInit = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      fetch("/api/auth/me", { headers })
        .then((res) => (res.ok ? res.json() : null))
        .then((userData) => {
          if (userData?.user) {
            setUserName(userData.user.name);
            setUserEmail(userData.user.email);
            setUserPos(userData.user.position || "Team Member");
            setUserCode(userData.user.employeeId || "TT-7821");
          }
        })
        .catch(() => {});

      // Check attendance state strictly for THIS logged-in employee
      const todayRecord = getEmployeeTodayRecord(email);
      const hour = new Date().getHours();
      let greeting = "Good morning";
      if (hour >= 12 && hour < 17) greeting = "Good afternoon";
      else if (hour >= 17) greeting = "Good evening";

      if (todayRecord) {
        setIsCheckedInToday(true);
        setMessages([
          {
            id: "msg_init",
            sender: "AI",
            text: `${greeting} ${name}! 👋 Welcome back to TRIVIK TECHNOLOGIES.\n\nYour attendance for today was recorded at ${todayRecord.checkInTime} (${todayRecord.status}). Your active shift is currently monitored.\n\nYou can click "Exit to Dashboard" anytime, or tell me "mark my check out" when your shift finishes.`,
            time: new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }),
            type: "STANDARD",
          },
        ]);
        return;
      }

      // Initial greeting for un-marked attendance
      setMessages([
        {
          id: "msg_init",
          sender: "AI",
          text: `${greeting} ${name}! ☀️ Welcome to TRIVIK TECHNOLOGIES.\n\nI am your Attendance AI Agent. Please confirm your attendance check-in to begin your active workday shift.\n\n👉 Type "mark my attendence" below or click the quick action button!`,
          time: new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }),
          type: "STANDARD",
        },
      ]);
    }
  }, []);

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [hasStartedChat, setHasStartedChat] = useState(false);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  const handleSendMessage = async (textToSend?: string) => {
    const messageText = (textToSend || input).trim();
    if (!messageText) return;

    const timeNow = new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });

    const userMsg: Message = {
      id: `usr_${Date.now()}`,
      sender: "USER",
      text: messageText,
      time: timeNow,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsTyping(true);
    setHasStartedChat(true);

    try {
      // Connect to live backend AI assistant endpoint with SQLite & audit integration
      const token = typeof window !== "undefined" ? localStorage.getItem("trivik_auth_token") : null;
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch("/api/chatbot", {
        method: "POST",
        headers,
        body: JSON.stringify({ message: messageText }),
      });

      if (res.ok) {
        const data = await res.json();
        setIsTyping(false);

        const aiMsg: Message = {
          id: `ai_${Date.now()}`,
          sender: "AI",
          text: data.reply,
          time: timeNow,
          type: data.type || "STANDARD",
          meta: data.meta,
          showDashboardRedirect: data.showDashboardRedirect,
        };

        setMessages((prev) => [...prev, aiMsg]);

        if (data.showDashboardRedirect || data.meta?.action === "CHECK_IN_CONFIRMED") {
          setIsCheckedInToday(true);
          setRedirecting(true);
          // Keep localStorage synced for instant client components
          recordEmployeeCheckIn(
            userEmail,
            { name: userName, employeeId: userCode },
            data.meta?.time || timeNow,
            Date.now()
          );
          setTimeout(() => {
            router.push("/employee/dashboard");
          }, 2200);
        } else if (data.meta?.action === "CHECK_OUT_CONFIRMED" || data.meta?.action === "CHECK_OUT_SUCCESS") {
          recordEmployeeCheckOut(userEmail, data.meta?.time || timeNow, Date.now());
        } else if (data.meta?.action === "HALF_DAY_LOGOUT_SUCCESS" || data.autoLogout) {
          // Half-Day Leave & Automatic Logout
          recordEmployeeHalfDayLogout(userEmail, data.meta?.time || timeNow, Date.now());
          try {
            localStorage.removeItem("attendflow_user");
            localStorage.removeItem("trivik_auth_token");
            sessionStorage.setItem("trivik_just_signed_out", "true");
            const todayStr = new Date().toISOString().split("T")[0];
            localStorage.setItem(`trivik_half_day_logged_out_${todayStr}_${userEmail.trim().toLowerCase()}`, "true");
          } catch {}

          // Automatically terminate session and redirect to login page
          setTimeout(() => {
            window.location.replace("/login?half_day=true");
          }, 2800);
        }
        return;
      }
    } catch (apiErr) {
      console.warn("Backend chatbot API unavailable, falling back to local reasoning:", apiErr);
    }

    // Resilient fallback logic
    setTimeout(async () => {
      setIsTyping(false);
      const lower = messageText.toLowerCase();
      const now = new Date();
      const exactTimeStr = now.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      const todayKey = now.toISOString().split("T")[0];

      let replyMsg: Message;

      // 1. CHECK-IN INTENT (matches "attendence" and "attendance")
      const isCheckIn =
        lower.includes("mark my attendence") ||
        lower.includes("mark my attendance") ||
        lower.includes("mark attendence") ||
        lower.includes("mark attendance") ||
        lower.includes("attendence mark") ||
        lower.includes("attendance mark") ||
        lower.includes("check in") ||
        lower.includes("check-in") ||
        lower.includes("check me in") ||
        lower.includes("punch in") ||
        lower.includes("mark in") ||
        lower.includes("good morning");

      if (isCheckIn) {
        if (isCheckedInToday) {
          replyMsg = {
            id: `ai_${Date.now()}`,
            sender: "AI",
            text: `You have already marked your check-in today! Your active shift is currently monitored. You can tell me "mark my check out" when your workday finishes.`,
            time: timeNow,
            type: "STANDARD",
          };
          setMessages((prev) => [...prev, replyMsg]);
          return;
        }

        // Capture actual GPS coordinates with high accuracy and zero cache
        const clientLoc = await getClientLocation(6000);

        let newRecord: any;
        try {
          const token = localStorage.getItem("trivik_auth_token");
          const headers: HeadersInit = { "Content-Type": "application/json" };
          if (token) headers["Authorization"] = `Bearer ${token}`;

          const res = await fetch("/api/attendance", {
            method: "POST",
            headers,
            credentials: "include",
            body: JSON.stringify({
              action: "CHECK_IN",
              latitude: clientLoc.latitude,
              longitude: clientLoc.longitude,
              accuracy: clientLoc.accuracy,
            }),
          });
          const data = await res.json();
          if (res.ok && data.record) {
            newRecord = data.record;
            const logs = getEmployeeAttendanceLogs(userEmail);
            const idx = logs.findIndex((l) => l.date === data.record.date);
            if (idx >= 0) logs[idx] = data.record;
            else logs.unshift(data.record);
            saveEmployeeLogs(userEmail, logs);
            localStorage.setItem(
              `trivik_today_attendance_${userEmail.trim().toLowerCase()}`,
              JSON.stringify({ ...data.record, isCheckedIn: true })
            );
            localStorage.setItem(
              "trivik_today_attendance",
              JSON.stringify({ ...data.record, isCheckedIn: true })
            );
          } else {
            newRecord = recordEmployeeCheckIn(
              userEmail,
              { name: userName, employeeId: userCode },
              exactTimeStr,
              now.getTime(),
              clientLoc
            );
          }
        } catch {
          newRecord = recordEmployeeCheckIn(
            userEmail,
            { name: userName, employeeId: userCode },
            exactTimeStr,
            now.getTime(),
            clientLoc
          );
        }

        setIsCheckedInToday(true);
        setRedirecting(true);

        const locLabel =
          newRecord.workLocation === "WFO"
            ? "Work From Office (Inside Brigade Rubix 200m geofence)"
            : newRecord.workLocation === "WFH"
            ? `Work From Home (${newRecord.distanceFromOfficeMeters ? `${(newRecord.distanceFromOfficeMeters / 1000).toFixed(2)} km` : "outside geofence"} from Brigade Rubix)`
            : "Location Not Verified (GPS unavailable or accuracy insufficient)";

        replyMsg = {
          id: `ai_${Date.now()}`,
          sender: "AI",
          text: `Welcome ${userName}! 🎯 Attendance recorded at ${newRecord.checkInTime} (${newRecord.status}).\n\n📍 Verified Work Location: ${locLabel}.\n\n🚀 Taking you to your Employee Dashboard...`,
          time: timeNow,
          type: "CONFIRMATION",
          showDashboardRedirect: true,
          meta: {
            action: "CHECK_IN_CONFIRMED",
            timestamp: `${newRecord.checkInTime} UTC`,
            status: newRecord.status,
            workLocation: newRecord.workLocation,
          },
        };

        // Automatically navigate to dashboard after 2.2 seconds
        setTimeout(() => {
          router.push("/employee/dashboard");
        }, 2200);
      } else if (
        lower.includes("how many days") ||
        lower.includes("attended this month") ||
        lower.includes("monthly report")
      ) {
        const stats = calculateEmployeeAttendanceStats(userEmail);
        const dayWord = stats.totalDaysPresent === 1 ? "day" : "days";
        const lateWord = stats.lateCount === 1 ? "late arrival" : "late arrivals";
        replyMsg = {
          id: `ai_${Date.now()}`,
          sender: "AI",
          text: `You have attended ${stats.totalDaysPresent} working ${dayWord} this month at TRIVIK TECHNOLOGIES with ${stats.lateCount} recorded ${lateWord}. Your punctuality score is ${stats.punctualityScore}.`,
          time: timeNow,
          type: "STANDARD",
        };
      } else if (
        lower.includes("i am leaving now") ||
        lower.includes("i'm leaving now") ||
        lower.includes("leaving now") ||
        lower.includes("going home now") ||
        lower.includes("i am going home") ||
        lower.includes("i'm going home") ||
        lower.includes("need to leave early") ||
        lower.includes("have to leave early") ||
        lower.includes("leaving early") ||
        lower.includes("take half day") ||
        lower.includes("take a half day") ||
        lower.includes("half day leave") ||
        lower.includes("half-day leave") ||
        lower.includes("half day logout") ||
        lower.includes("yes, confirm half-day") ||
        lower.includes("yes confirm half-day") ||
        lower.includes("confirm half-day") ||
        lower.includes("confirm half day")
      ) {
        const halfRecord = recordEmployeeHalfDayLogout(userEmail, exactTimeStr, now.getTime());
        if (halfRecord) {
          replyMsg = {
            id: `ai_${Date.now()}`,
            sender: "AI",
            text: `✅ **Half-Day Leave Recorded Successfully**\n\n• **Employee:** ${userName} (${userCode})\n• **Departure Time:** ${halfRecord.checkOutTime}\n• **Status:** Half-Day\n• **Total Working Hours:** ${halfRecord.grossHours} (Net: ${halfRecord.netHours})\n• **Verification Token:** \`${halfRecord.token}\`\n\n👋 Your session has been automatically terminated and you have been logged out. Re-login is disabled for the remainder of today. You may log in again on the next working day.`,
            time: timeNow,
            type: "HALF_DAY_CONFIRMATION",
            autoLogout: true,
            meta: {
              action: "HALF_DAY_LOGOUT_SUCCESS",
              time: halfRecord.checkOutTime || undefined,
              status: "Half-Day",
              grossHours: halfRecord.grossHours || undefined,
              netHours: halfRecord.netHours || undefined,
              token: halfRecord.token || undefined,
            },
          };
          try {
            localStorage.removeItem("attendflow_user");
            localStorage.removeItem("trivik_auth_token");
            sessionStorage.setItem("trivik_just_signed_out", "true");
            const todayStr = new Date().toISOString().split("T")[0];
            localStorage.setItem(`trivik_half_day_logged_out_${todayStr}_${userEmail.trim().toLowerCase()}`, "true");
          } catch {}
          setTimeout(() => {
            window.location.replace("/login?half_day=true");
          }, 2800);
        } else {
          replyMsg = {
            id: `ai_${Date.now()}`,
            sender: "AI",
            text: `⚠️ You have not checked in yet today! A half-day departure cannot be recorded without an initial check-in.`,
            time: timeNow,
            type: "WARNING",
          };
        }
      } else if (
        lower.startsWith("can i ") ||
        lower.startsWith("may i ") ||
        lower.startsWith("should i ") ||
        lower.includes("might leave") ||
        lower.includes("planning to leave") ||
        lower.includes("leaving soon")
      ) {
        replyMsg = {
          id: `ai_${Date.now()}`,
          sender: "AI",
          text: `⚠️ **Confirm Half-Day Logout**\n\nAre you sure you want to take a half-day and log out now?\n\nIf you are leaving now, please confirm by typing **"I am leaving now"** or **"Yes, confirm half-day logout"**. Once logged out, you will not be able to log in again for the remainder of today.`,
          time: timeNow,
          type: "WARNING",
        };
      } else if (
        lower.includes("check out") ||
        lower.includes("check-out") ||
        lower.includes("clock out") ||
        lower.includes("punch out") ||
        lower.includes("sign out")
      ) {
        const outRecord = recordEmployeeCheckOut(userEmail, exactTimeStr, now.getTime());
        if (outRecord) {
          replyMsg = {
            id: `ai_${Date.now()}`,
            sender: "AI",
            text: `Your check-out has been successfully recorded at ${outRecord.checkOutTime}. Gross duration: ${outRecord.grossHours}, Net working hours: ${outRecord.netHours}. Enjoy your evening, ${userName}!`,
            time: timeNow,
            type: "CONFIRMATION",
            meta: {
              action: "CHECK_OUT_CONFIRMED",
              timestamp: `${outRecord.checkOutTime} UTC`,
              status: "Shift Completed",
            },
          };
        } else {
          replyMsg = {
            id: `ai_${Date.now()}`,
            sender: "AI",
            text: `You have not checked in yet today! Type "mark my attendence" first so I can record your check-in.`,
            time: timeNow,
            type: "WARNING",
          };
        }
      } else if (
        lower.includes("status") ||
        lower.includes("am i checked in") ||
        lower.includes("check my status") ||
        lower.includes("today attendance")
      ) {
        const stats = calculateEmployeeAttendanceStats(userEmail);
        if (stats.isCheckedIn && stats.todayRecord) {
          replyMsg = {
            id: `ai_${Date.now()}`,
            sender: "AI",
            text: `📊 Today's Attendance Status:\n• State: Marked Present (${stats.todayRecord.status})\n• Check-In Time: ${stats.todayRecord.checkInTime}\n• Check-Out Time: ${stats.todayRecord.checkOutTime || "Active Shift"}\n• Active Duration: ${stats.liveActiveDuration}\n• Mode: Zero-Biometric Session Verified`,
            time: timeNow,
            type: "STANDARD",
          };
        } else {
          replyMsg = {
            id: `ai_${Date.now()}`,
            sender: "AI",
            text: `⚠️ You are currently NOT checked in for today. Type "mark my attendence" or click the quick action below to record your check-in right now!`,
            time: timeNow,
            type: "STANDARD",
          };
        }
      } else if (lower.includes("working hour") || lower.includes("hour")) {
        const stats = calculateEmployeeAttendanceStats(userEmail);
        replyMsg = {
          id: `ai_${Date.now()}`,
          sender: "AI",
          text: `⏱️ Hours Summary for ${userName}:\n• Logged Sessions: ${stats.totalDaysPresent} day(s) this month\n• Today: ${stats.isCheckedIn ? `Active (${stats.liveActiveDuration})` : "0.0 hrs"}\n• Punctuality: ${stats.punctualityScore}`,
          time: timeNow,
          type: "STANDARD",
        };
      } else if (
        lower.includes("holiday") ||
        lower.includes("holidays") ||
        lower.includes("sunday") ||
        lower.includes("sundays") ||
        lower.includes("karnataka") ||
        lower.includes("weekly off")
      ) {
        const todayHoliday = getHolidayDetails(new Date());
        const upcoming = getUpcomingKarnatakaHolidays(new Date(), 4);
        const upcomingList = upcoming
          .map((h) => `• ${h.date} (${h.dayOfWeek}): ${h.name}`)
          .join("\n");

        const statusNote = todayHoliday.isHoliday
          ? `🎉 Today is an Official Holiday: ${todayHoliday.name} (${todayHoliday.description})`
          : `📅 Today is a standard working day. Next state holiday: ${upcoming[0]?.name || "Upcoming"} on ${upcoming[0]?.date || ""}.`;

        replyMsg = {
          id: `ai_${Date.now()}`,
          sender: "AI",
          text: `🏛️ Karnataka Government Holidays & Sunday Weekly Off Policy:\n\n${statusNote}\n\n• Automatic Leave/Holiday: All Karnataka Government public holidays and all Sundays are automatically marked as Leave/Holiday in your attendance system.\n• No Leave Deduction: You do NOT need to apply for leave on these days—they are credited automatically without deducting from your casual/sick leave balance.\n\n📅 Upcoming Karnataka Holidays (2026):\n${upcomingList}`,
          time: timeNow,
          type: "STANDARD",
        };
      } else if (lower.includes("leave")) {
        replyMsg = {
          id: `ai_${Date.now()}`,
          sender: "AI",
          text: "I can process your TRIVIK leave request! Please provide the leave category (Casual, Sick, Paid), start date, and end date.",
          time: timeNow,
          type: "STANDARD",
        };
      } else {
        replyMsg = {
          id: `ai_${Date.now()}`,
          sender: "AI",
          text: `Hello ${userName}! You can say:\n• "mark my attendence" to check in automatically\n• "mark my check out" to log shift departure\n• "what is my status?" to view today's record\n• "check hours" to inspect your progress`,
          time: timeNow,
          type: "STANDARD",
        };
      }

      setMessages((prev) => [...prev, replyMsg]);
    }, 600);
  };

  return (
    <div className="h-screen bg-slate-50 flex overflow-hidden">
      {/* Left Navigation Sidebar */}
      <aside className="w-72 bg-white border-r border-slate-200 hidden md:flex flex-col justify-between shrink-0">
        <div>
          {/* Brand header */}
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <Link href="/employee/dashboard" className="flex items-center gap-2 group">
              <Image
                src="/trivik-logo.png"
                alt="TRIVIK TECHNOLOGIES Logo"
                width={150}
                height={46}
                priority
                className="object-contain"
              />
            </Link>

            <Link
              href="/employee/dashboard"
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition"
              title="Return to Dashboard"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
          </div>

          {/* New Chat Button */}
          <div className="p-4">
            <button
              onClick={() => {
                setMessages([
                  {
                    id: `msg_${Date.now()}`,
                    sender: "AI",
                    text: `Hello ${userName}! Starting a new attendance session. Type "mark my attendence" to check in.`,
                    time: new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }),
                    type: "STANDARD",
                  },
                ]);
                setHasStartedChat(false);
              }}
              className="w-full py-2.5 px-3 bg-brand-50 hover:bg-brand-100 text-brand-700 font-semibold text-xs rounded-xl border border-brand-200 transition flex items-center justify-center gap-2 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Start New Chat</span>
            </button>
          </div>

          {/* Recent topics / Quick Shortcuts */}
          <div className="px-4 py-2 space-y-1">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">
              Quick Shortcuts
            </p>
            <button
              onClick={() => handleSendMessage("mark my attendence")}
              className="w-full text-left p-2.5 rounded-xl hover:bg-slate-100 text-xs text-slate-700 transition flex items-center gap-2 font-medium"
            >
              <Zap className="w-3.5 h-3.5 text-brand-600" />
              <span>Mark My Attendance</span>
            </button>
            <button
              onClick={() => handleSendMessage("what is my status?")}
              className="w-full text-left p-2.5 rounded-xl hover:bg-slate-100 text-xs text-slate-700 transition flex items-center gap-2 font-medium"
            >
              <Clock className="w-3.5 h-3.5 text-slate-500" />
              <span>Today&apos;s Status & Check-In</span>
            </button>
            <button
              onClick={() => handleSendMessage("Check my working hours this week")}
              className="w-full text-left p-2.5 rounded-xl hover:bg-slate-100 text-xs text-slate-700 transition flex items-center gap-2 font-medium"
            >
              <History className="w-3.5 h-3.5 text-slate-500" />
              <span>Working Hours Query</span>
            </button>
            <button
              onClick={() => handleSendMessage("I need to apply for leave")}
              className="w-full text-left p-2.5 rounded-xl hover:bg-slate-100 text-xs text-slate-700 transition flex items-center gap-2 font-medium"
            >
              <CalendarDays className="w-3.5 h-3.5 text-slate-500" />
              <span>Casual Leave Request</span>
            </button>
          </div>
        </div>

        {/* User Footer */}
        <div className="p-4 border-t border-slate-100 space-y-2">
          <div className="flex items-center gap-3 p-2 rounded-xl bg-slate-50 border border-slate-200">
            <div className="w-8 h-8 rounded-full bg-brand-600 text-white font-bold text-xs flex items-center justify-center uppercase">
              {userName.substring(0, 2)}
            </div>
            <div className="overflow-hidden">
              <p className="text-xs font-bold text-slate-800 truncate">{userName}</p>
              <p className="text-[10px] text-slate-500 truncate">
                {userPos} • {userCode}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Chat Interface */}
      <div className="flex-1 flex flex-col h-full overflow-hidden">
        {/* Chat Header */}
        <header className="bg-white border-b border-slate-200 px-3 sm:px-6 py-3 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Mobile menu button */}
            <button
              onClick={() => setMobileDrawerOpen(true)}
              className="md:hidden p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition"
              aria-label="Open chat options"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-tr from-brand-600 to-indigo-500 flex items-center justify-center text-white shadow-sm shrink-0">
              <Bot className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div>
              <h2 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-1.5 sm:gap-2">
                <span className="truncate">TRIVIK Attendance Assistant</span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Active
                </span>
              </h2>
              <p className="text-[10px] sm:text-[11px] text-slate-500 hidden sm:block">
                TRIVIK TECHNOLOGIES Zero-Biometric Session • Sub-second server validation
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/employee/dashboard"
              className="text-xs font-semibold text-slate-700 hover:text-slate-900 bg-white border border-slate-200 hover:border-slate-300 px-2.5 sm:px-3.5 py-1.5 rounded-xl shadow-sm transition flex items-center gap-1 shrink-0"
            >
              <span className="hidden sm:inline">Exit to Dashboard</span>
              <span className="sm:hidden">Dashboard</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </header>

        {/* Mobile Slide-over Drawer for Chatbot */}
        {mobileDrawerOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            <div
              className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm"
              onClick={() => setMobileDrawerOpen(false)}
            />
            <div className="relative w-72 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col justify-between z-10 animate-slideRight">
              <div>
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
                    onClick={() => setMobileDrawerOpen(false)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-4">
                  <button
                    onClick={() => {
                      setMessages([
                        {
                          id: `msg_${Date.now()}`,
                          sender: "AI",
                          text: `Hello ${userName}! Starting a new attendance session. Type "mark my attendence" to check in.`,
                          time: new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }),
                          type: "STANDARD",
                        },
                      ]);
                      setHasStartedChat(false);
                      setMobileDrawerOpen(false);
                    }}
                    className="w-full py-2.5 px-3 bg-brand-50 hover:bg-brand-100 text-brand-700 font-semibold text-xs rounded-xl border border-brand-200 transition flex items-center justify-center gap-2 shadow-sm"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Start New Chat</span>
                  </button>
                </div>

                <div className="px-4 py-2 space-y-1">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                    Quick Shortcuts
                  </p>
                  <button
                    onClick={() => {
                      handleSendMessage("mark my attendence");
                      setMobileDrawerOpen(false);
                    }}
                    className="w-full text-left p-2.5 rounded-xl hover:bg-slate-100 text-xs text-slate-700 transition flex items-center gap-2 font-medium"
                  >
                    <Zap className="w-3.5 h-3.5 text-brand-600" />
                    <span>Mark My Attendance</span>
                  </button>
                  <button
                    onClick={() => {
                      handleSendMessage("what is my status?");
                      setMobileDrawerOpen(false);
                    }}
                    className="w-full text-left p-2.5 rounded-xl hover:bg-slate-100 text-xs text-slate-700 transition flex items-center gap-2 font-medium"
                  >
                    <Clock className="w-3.5 h-3.5 text-slate-500" />
                    <span>Today&apos;s Status</span>
                  </button>
                  <button
                    onClick={() => {
                      handleSendMessage("Check my working hours");
                      setMobileDrawerOpen(false);
                    }}
                    className="w-full text-left p-2.5 rounded-xl hover:bg-slate-100 text-xs text-slate-700 transition flex items-center gap-2 font-medium"
                  >
                    <History className="w-3.5 h-3.5 text-slate-500" />
                    <span>Hours Summary</span>
                  </button>
                </div>
              </div>

              <div className="p-4 border-t border-slate-100">
                <div className="flex items-center gap-2.5 p-2 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="w-8 h-8 rounded-full bg-brand-600 text-white font-bold text-xs flex items-center justify-center uppercase">
                    {userName.substring(0, 2)}
                  </div>
                  <div className="overflow-hidden">
                    <p className="text-xs font-bold text-slate-800 truncate">{userName}</p>
                    <p className="text-[10px] text-slate-500 truncate">{userCode}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Message Stream */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {!hasStartedChat && (
            <div className="max-w-xl mx-auto my-4 text-center bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 shadow-sm space-y-4">
              <div className="inline-block p-2.5 bg-slate-50 border border-slate-200/80 rounded-2xl shadow-sm">
                <Image
                  src="/trivik-logo.png"
                  alt="TRIVIK TECHNOLOGIES"
                  width={220}
                  height={68}
                  priority
                  className="object-contain"
                />
              </div>

              <div>
                <h3 className="text-lg font-bold text-slate-900 mt-2">
                  Hello {userName}! Welcome to TRIVIK TECHNOLOGIES.
                </h3>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                  Your intelligent attendance assistant. Mark your attendance with 1 command, or ask about shift hours.
                </p>
              </div>

              {/* High-Visibility Primary Action: Mark My Attendance */}
              {!isCheckedInToday && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => handleSendMessage("mark my attendence")}
                    className="w-full py-3 px-4 bg-gradient-to-r from-brand-600 via-indigo-600 to-cyan-600 hover:from-brand-700 hover:to-indigo-700 text-white font-bold rounded-2xl shadow-lg shadow-brand-500/25 hover:shadow-xl transition-all flex items-center justify-center gap-2 text-sm"
                  >
                    <Zap className="w-4 h-4 text-amber-300" />
                    <span>Mark My Attendance Now</span>
                  </button>
                  <p className="text-[11px] text-slate-400 mt-2">
                    Click above or type &quot;mark my attendence&quot; in the chat box below.
                  </p>
                </div>
              )}

              {/* Secondary Quick Prompts */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 text-left">
                <button
                  type="button"
                  onClick={() => handleSendMessage("what is my status?")}
                  className="p-3 rounded-xl border border-slate-200 hover:border-brand-500 hover:bg-brand-50/50 text-xs font-semibold text-slate-800 transition flex items-center justify-between"
                >
                  <span>📊 Today&apos;s Status</span>
                  <span className="text-[10px] text-brand-600">Click</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSendMessage("How many days have I attended this month?")}
                  className="p-3 rounded-xl border border-slate-200 hover:border-brand-500 hover:bg-brand-50/50 text-xs font-semibold text-slate-800 transition flex items-center justify-between"
                >
                  <span>📅 Check Monthly Days</span>
                  <span className="text-[10px] text-brand-600">Click</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSendMessage("Check my working hours this week")}
                  className="p-3 rounded-xl border border-slate-200 hover:border-brand-500 hover:bg-brand-50/50 text-xs font-semibold text-slate-800 transition flex items-center justify-between"
                >
                  <span>⏱️ Check My Working Hours</span>
                  <span className="text-[10px] text-brand-600">Click</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSendMessage("mark my check out")}
                  className="p-3 rounded-xl border border-slate-200 hover:border-brand-500 hover:bg-brand-50/50 text-xs font-semibold text-slate-800 transition flex items-center justify-between"
                >
                  <span>🚪 Mark Check-Out</span>
                  <span className="text-[10px] text-brand-600">Click</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSendMessage("I am leaving now")}
                  className="p-3 rounded-xl border border-amber-200 hover:border-amber-500 hover:bg-amber-50/50 text-xs font-semibold text-amber-900 transition flex items-center justify-between sm:col-span-2"
                >
                  <span>👋 I am Leaving Now (Half-Day Early Logout)</span>
                  <span className="text-[10px] text-amber-600">Click</span>
                </button>
              </div>
            </div>
          )}

          {/* Render Messages */}
          {messages.map((msg) => {
            const isUser = msg.sender === "USER";
            return (
              <div
                key={msg.id}
                className={`flex gap-3 max-w-2xl ${isUser ? "ml-auto justify-end" : "mr-auto justify-start"}`}
              >
                {!isUser && (
                  <div className="w-8 h-8 rounded-xl bg-brand-600 text-white flex items-center justify-center shrink-0 shadow-sm mt-0.5">
                    <Bot className="w-4 h-4" />
                  </div>
                )}

                <div className={`space-y-1.5 ${isUser ? "items-end" : "items-start"}`}>
                  <div
                    className={`rounded-2xl px-4 py-3 text-xs leading-relaxed shadow-sm ${
                      isUser
                        ? "bg-brand-600 text-white rounded-tr-sm"
                        : msg.type === "CONFIRMATION"
                        ? "bg-emerald-50 border border-emerald-300 text-emerald-950 rounded-tl-sm"
                        : "bg-white border border-slate-200 text-slate-800 rounded-tl-sm"
                    }`}
                  >
                    {msg.type === "CONFIRMATION" && (
                      <div className="flex items-center gap-1.5 font-bold text-emerald-800 mb-1.5 pb-1 border-b border-emerald-200/80">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span>TRIVIK Attendance System Confirmation</span>
                      </div>
                    )}

                    {(msg.type === "HALF_DAY_CONFIRMATION" || msg.meta?.action === "HALF_DAY_LOGOUT_SUCCESS") && (
                      <div className="flex items-center gap-1.5 font-bold text-amber-800 mb-1.5 pb-1 border-b border-amber-200/80">
                        <CheckCircle2 className="w-4 h-4 text-amber-600" />
                        <span>TRIVIK Half-Day Attendance & Logout Confirmation</span>
                      </div>
                    )}

                    <p className="whitespace-pre-line">{msg.text}</p>

                    {/* Receipt Meta Card */}
                    {msg.meta && (
                      <div className="mt-2.5 p-3 rounded-xl bg-white border border-emerald-200 font-mono text-[11px] text-emerald-900 space-y-1 shadow-sm">
                        <div className="flex justify-between">
                          <span>Action:</span>
                          <span className="font-bold">{msg.meta.action}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Server Time:</span>
                          <span>{msg.meta.time || msg.meta.timestamp}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Status:</span>
                          <span className={`font-bold ${msg.meta.status === "Half-Day" ? "text-amber-700" : "text-emerald-700"}`}>{msg.meta.status}</span>
                        </div>
                        {msg.meta.grossHours && (
                          <div className="flex justify-between">
                            <span>Working Hours:</span>
                            <span className="font-semibold text-slate-700">{msg.meta.grossHours} (Net: {msg.meta.netHours})</span>
                          </div>
                        )}
                        <div className="flex justify-between pt-1 border-t border-emerald-100 text-[10px] text-slate-500">
                          <span>Verification:</span>
                          <span>{msg.meta.token || "Zero-Biometric Token"}</span>
                        </div>
                      </div>
                    )}

                    {/* Auto-Logout / Session Terminated Notification Banner */}
                    {(msg.autoLogout || msg.meta?.action === "HALF_DAY_LOGOUT_SUCCESS") && (
                      <div className="mt-3 p-3 bg-gradient-to-r from-amber-600 to-orange-600 rounded-xl text-white flex items-center justify-between gap-3 shadow-md animate-pulse">
                        <div>
                          <p className="font-bold text-xs">Half-Day Recorded • Session Terminated</p>
                          <p className="text-[10px] text-amber-100">
                            Logged out successfully. Redirecting to login portal in 3 seconds...
                          </p>
                        </div>
                        <Loader2 className="w-4 h-4 animate-spin text-white shrink-0" />
                      </div>
                    )}

                    {/* Prominent Next Action Card: Proceed to Dashboard */}
                    {msg.showDashboardRedirect && (
                      <div className="mt-3 p-3 bg-gradient-to-r from-brand-600 to-indigo-600 rounded-xl text-white flex items-center justify-between gap-3 shadow-md">
                        <div>
                          <p className="font-bold text-xs">Attendance Successfully Recorded</p>
                          <p className="text-[10px] text-brand-100">
                            Redirecting to your dashboard in a few seconds...
                          </p>
                        </div>
                        <Link
                          href="/employee/dashboard"
                          className="px-3.5 py-1.5 bg-white text-brand-700 hover:bg-brand-50 rounded-lg text-xs font-bold shrink-0 transition flex items-center gap-1 shadow-sm"
                        >
                          <span>Proceed to Dashboard</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    )}
                  </div>

                  <p
                    className={`text-[10px] text-slate-400 px-1 ${
                      isUser ? "text-right" : "text-left"
                    }`}
                  >
                    {msg.time}
                  </p>
                </div>

                {isUser && (
                  <div className="w-8 h-8 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0 shadow-sm mt-0.5 font-bold text-xs uppercase">
                    {userName.substring(0, 2)}
                  </div>
                )}
              </div>
            );
          })}

          {isTyping && (
            <div className="flex gap-3 max-w-xl mr-auto">
              <div className="w-8 h-8 rounded-xl bg-brand-600 text-white flex items-center justify-center shrink-0 shadow-sm mt-0.5">
                <Bot className="w-4 h-4" />
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-sm px-4 py-2.5 text-xs text-slate-500 shadow-sm flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-600" />
                <span>TRIVIK AI is processing your attendance...</span>
              </div>
            </div>
          )}

          <div ref={chatBottomRef} />
        </div>

        {/* Input Dock */}
        <div className="p-4 bg-white border-t border-slate-200 space-y-2">
          {/* Quick Action Chips */}
          <div className="max-w-4xl mx-auto flex items-center gap-2 overflow-x-auto text-[11px] pb-1">
            <button
              type="button"
              onClick={() => handleSendMessage("mark my attendence")}
              className="px-3 py-1 bg-brand-50 hover:bg-brand-100 text-brand-700 font-bold border border-brand-200/80 rounded-xl whitespace-nowrap transition flex items-center gap-1"
            >
              <Zap className="w-3.5 h-3.5 text-brand-600" />
              <span>mark my attendence</span>
            </button>
            <button
              type="button"
              onClick={() => handleSendMessage("what is my status?")}
              className="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl whitespace-nowrap transition"
            >
              📊 status
            </button>
            <button
              type="button"
              onClick={() => handleSendMessage("check working hours")}
              className="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl whitespace-nowrap transition"
            >
              ⏱️ hours
            </button>
            <button
              type="button"
              onClick={() => handleSendMessage("mark my check out")}
              className="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl whitespace-nowrap transition"
            >
              🚪 mark check-out
            </button>
            <button
              type="button"
              onClick={() => handleSendMessage("I am leaving now")}
              className="px-3 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 font-semibold border border-amber-200/80 rounded-xl whitespace-nowrap transition"
            >
              👋 I am leaving now (Half-Day)
            </button>
            <Link
              href="/employee/dashboard"
              className="ml-auto px-3 py-1 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-xl whitespace-nowrap transition flex items-center gap-1 text-[11px]"
            >
              <span>Dashboard</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="max-w-4xl mx-auto flex items-center gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-2 focus-within:ring-2 focus-within:ring-brand-500/20 focus-within:border-brand-600 transition"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder='Type "mark my attendence" or ask a question...'
              className="flex-1 bg-transparent px-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim()}
              className="p-2.5 bg-brand-600 hover:bg-brand-700 disabled:bg-slate-300 text-white rounded-xl shadow-md transition flex items-center justify-center"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>

          <p className="text-center text-[10px] text-slate-400 mt-2">
            TRIVIK TECHNOLOGIES • Server-authoritative timekeeping with zero biometric footprint.
          </p>
        </div>
      </div>
    </div>
  );
}
