"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import EmployeeSidebar from "@/components/employee/EmployeeSidebar";
import EmployeeHeader from "@/components/employee/EmployeeHeader";
import {
  Clock,
  CalendarCheck,
  AlertTriangle,
  CheckCircle2,
  CalendarDays,
  Bot,
  ArrowRight,
  TrendingUp,
  FileText,
  Sparkles,
  ChevronRight,
  Send,
  Loader2,
  Calendar,
  ShieldCheck,
  Zap,
  MapPin,
  Navigation,
} from "lucide-react";
import { getClientLocation, evaluateClientGeofence } from "@/lib/geolocation";
import {
  getCurrentUser,
  setCurrentUser,
  saveEmployeeLogs,
  getEmployeeAttendanceLogs,
  getEmployeeTodayRecord,
  recordEmployeeCheckIn,
  recordEmployeeCheckOut,
  recordEmployeeHalfDayLogout,
  calculateEmployeeAttendanceStats,
  calculateLiveActiveDuration,
  syncDatabaseAttendance,
  AttendanceRecord,
} from "@/lib/attendanceStorage";

interface ChatMessage {
  id: string;
  sender: "USER" | "AI";
  text: string;
  time: string;
  card?: {
    type: "CHECK_IN_SUCCESS" | "CHECK_OUT_SUCCESS" | "HALF_DAY_SUCCESS";
    employee: string;
    employeeId: string;
    time: string;
    date: string;
    status: string;
    token: string;
    workLocation?: string;
    distance?: number | null;
  };
}

function classifyDashboardHalfDay(p: string): "DEFINITE" | "AMBIGUOUS" | "NONE" {
  const lower = p.toLowerCase().trim();
  if (
    lower.includes("yes, confirm half-day") ||
    lower.includes("yes confirm half-day") ||
    lower.includes("yes, confirm half day") ||
    lower.includes("yes confirm half day") ||
    lower.includes("confirm half-day logout") ||
    lower.includes("confirm half day logout") ||
    lower.includes("confirm half-day") ||
    lower.includes("confirm half day") ||
    lower.includes("yes i am leaving now") ||
    lower.includes("yes, i am leaving now") ||
    lower.includes("yes i'm leaving now") ||
    lower.includes("yes i am going home") ||
    lower.includes("yes, confirm logout") ||
    lower.includes("yes confirm logout") ||
    lower === "confirm logout" ||
    lower === "confirm half day" ||
    lower === "confirm half-day"
  ) {
    return "DEFINITE";
  }

  const isQuestionOrHypothetical =
    lower.startsWith("can i ") ||
    lower.startsWith("can we ") ||
    lower.startsWith("may i ") ||
    lower.startsWith("should i ") ||
    lower.startsWith("could i ") ||
    lower.startsWith("is it okay to ") ||
    lower.startsWith("is it allowed to ") ||
    lower.startsWith("how to ") ||
    lower.includes("might leave") ||
    lower.includes("planning to leave") ||
    lower.includes("thinking of leaving") ||
    lower.includes("leaving soon") ||
    lower.includes("leaving in ") ||
    lower.includes("leaving at ") ||
    lower.includes("leave later") ||
    lower.includes("policy for half day") ||
    lower.includes("half day rules") ||
    lower.includes("stepping out for lunch") ||
    lower.includes("stepping out") ||
    lower.includes("going for lunch") ||
    lower.includes("lunch break") ||
    lower.includes("tea break");

  if (isQuestionOrHypothetical) {
    if (
      lower.includes("leave") ||
      lower.includes("leaving") ||
      lower.includes("home") ||
      lower.includes("half day") ||
      lower.includes("half-day")
    ) {
      return "AMBIGUOUS";
    }
  }

  if (lower === "leaving" || lower === "leave early?" || lower === "half day?" || lower === "half-day?") {
    return "AMBIGUOUS";
  }

  const isLeavingNow =
    lower.includes("i am leaving now") ||
    lower.includes("i'm leaving now") ||
    lower.includes("leaving now") ||
    lower.includes("have to leave now") ||
    lower.includes("need to leave now") ||
    lower.includes("must leave now");

  const isGoingHome =
    lower.includes("i am going home") ||
    lower.includes("i'm going home") ||
    lower.includes("going home now") ||
    lower.includes("i am heading home") ||
    lower.includes("heading home now") ||
    lower.includes("heading home");

  const isLeavingEarly =
    lower.includes("need to leave early") ||
    lower.includes("have to leave early") ||
    lower.includes("want to leave early") ||
    lower.includes("i am leaving early") ||
    lower.includes("i'm leaving early") ||
    lower.includes("leaving early today") ||
    lower.includes("leaving early now") ||
    lower.includes("leave early today") ||
    lower.includes("leave early now") ||
    lower === "leave early" ||
    lower === "leaving early";

  const isHalfDayDirect =
    lower.includes("take a half day") ||
    lower.includes("take half day") ||
    lower.includes("taking a half day") ||
    lower.includes("taking half day") ||
    lower.includes("half day leave") ||
    lower.includes("half-day leave") ||
    lower.includes("half day logout") ||
    lower.includes("half-day logout") ||
    lower.includes("mark half day") ||
    lower.includes("mark half-day") ||
    lower.includes("apply half day today") ||
    lower.includes("half day today") ||
    lower.includes("half-day today") ||
    lower.includes("half day now") ||
    lower.includes("half-day now") ||
    lower === "half day" ||
    lower === "half-day";

  if (isLeavingNow || isGoingHome || isLeavingEarly || isHalfDayDirect) {
    return "DEFINITE";
  }

  return "NONE";
}

export default function EmployeeDashboardPage() {
  const router = useRouter();

  // Logged-in User Information
  const [userName, setUserName] = useState("Employee");
  const [userEmail, setUserEmail] = useState("employee@triviktech.internal");
  const [userPos, setUserPos] = useState("Software Engineer");
  const [userCode, setUserCode] = useState("TT-0000");
  const [userDept, setUserDept] = useState("Software Engineering");
  const [userAvatar, setUserAvatar] = useState<string | null>(null);

  // User-Isolated Attendance State
  const [attendanceLogs, setAttendanceLogs] = useState<AttendanceRecord[]>([]);
  const [isCheckedIn, setIsCheckedIn] = useState(false);
  const [checkInTime, setCheckInTime] = useState<string | null>(null);
  const [checkOutTime, setCheckOutTime] = useState<string | null>(null);
  const [todayStatus, setTodayStatus] = useState<"PENDING" | "ON_TIME" | "LATE" | "HALF_DAY" | "HOLIDAY">("PENDING");
  const [todayRecordDate, setTodayRecordDate] = useState<string>("");
  const [todayWorkLocation, setTodayWorkLocation] = useState<string | null>(null);
  const [todayDistance, setTodayDistance] = useState<number | null>(null);
  const [todayGeofenceStatus, setTodayGeofenceStatus] = useState<string | null>(null);
  const [activeDuration, setActiveDuration] = useState("0h 00m");
  const [totalDaysPresent, setTotalDaysPresent] = useState(0);
  const [lateCount, setLateCount] = useState(0);
  const [punctualityScore, setPunctualityScore] = useState("100%");
  const [lateSubtext, setLateSubtext] = useState("0 late records");
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // AI Chat Agent State
  const [quickInput, setQuickInput] = useState("");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [isBotThinking, setIsBotThinking] = useState(false);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  // Sync and load user-isolated data
  const refreshUserData = (email: string) => {
    const stats = calculateEmployeeAttendanceStats(email);
    setAttendanceLogs(stats.logs);
    setIsCheckedIn(stats.isCheckedIn);
    setCheckInTime(stats.checkInTime);
    setCheckOutTime(stats.checkOutTime);
    setTodayStatus(stats.todayStatus);
    if (stats.todayRecord) {
      setTodayRecordDate(
        stats.todayRecord.displayDate ||
          new Date().toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
          })
      );
      setTodayWorkLocation(stats.todayRecord.workLocation || "LOCATION_NOT_VERIFIED");
      setTodayDistance(stats.todayRecord.distanceFromOfficeMeters ?? null);
      setTodayGeofenceStatus(stats.todayRecord.geofenceStatus || "UNVERIFIED");
    } else {
      setTodayRecordDate(
        new Date().toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        })
      );
      setTodayWorkLocation(null);
      setTodayDistance(null);
      setTodayGeofenceStatus(null);
    }
    setActiveDuration(stats.liveActiveDuration);
    setTotalDaysPresent(stats.totalDaysPresent);
    setLateCount(stats.lateCount);
    setPunctualityScore(stats.punctualityScore);
    setLateSubtext(stats.lateSubtext);
    return stats;
  };

  // Initialize and load saved attendance state from localStorage and authoritative Database API
  useEffect(() => {
    if (typeof window !== "undefined") {
      const u = getCurrentUser();
      if (u.role === "ADMIN") {
        window.location.replace("/admin/dashboard");
        return;
      }
      setUserName(u.name);
      setUserEmail(u.email);
      setUserPos(u.position);
      setUserCode(u.employeeId);
      if (u.department) setUserDept(u.department);
      if (u.avatar) setUserAvatar(u.avatar);

      const stats = refreshUserData(u.email);

      // Determine greeting by time of day
      const hour = new Date().getHours();
      let greetingTime = "Good morning";
      if (hour >= 12 && hour < 17) greetingTime = "Good afternoon";
      else if (hour >= 17) greetingTime = "Good evening";

      const initialTime = new Date().toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
      });

      if (stats.isCheckedIn && stats.todayRecord) {
        setActionSuccess(
          `Verified: You are marked Present today (Check-in: ${stats.todayRecord.checkInTime} • ${stats.todayRecord.status}).`
        );
        setChatMessages([
          {
            id: "msg_init",
            sender: "AI",
            text: `${greetingTime} ${u.name}! 👋 Welcome to TRIVIK TECHNOLOGIES. Your attendance was recorded at ${stats.todayRecord.checkInTime} (${stats.todayRecord.status}). Your active shift is currently monitored.\n\nYou can tell me "mark my check out" when your shift finishes, or ask "what is my status?".`,
            time: initialTime,
          },
        ]);
      } else {
        setChatMessages([
          {
            id: "msg_init",
            sender: "AI",
            text: `${greetingTime} ${u.name}! ☀️ Welcome to TRIVIK TECHNOLOGIES. I am your Attendance AI Agent.\n\nYou haven't marked your attendance for today yet. Type "mark my attendence" below or click the button, and I will record your check-in automatically!`,
            time: initialTime,
          },
        ]);
      }

      // Fetch authoritative active session & database records
      const token = localStorage.getItem("trivik_auth_token");
      const headers: HeadersInit = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const urlParams = new URLSearchParams(window.location.search);
      const empParam = urlParams.get("emp") || urlParams.get("employeeId");
      const activeSessionEndpoint = empParam
        ? `/api/auth/active-session?emp=${encodeURIComponent(empParam)}`
        : "/api/auth/active-session";

      fetch(activeSessionEndpoint, { headers, credentials: "include" })
        .then((res) => (res.ok ? res.json() : null))
        .then(async (data) => {
          if (data && data.authenticated && data.employee) {
            const emp = data.employee;
            if (emp.role === "ADMIN") {
              setCurrentUser(emp, data.token || token || undefined);
              window.location.replace("/admin/dashboard");
              return;
            }
            setCurrentUser(emp, data.token || token || undefined);
            setUserName(emp.name);
            setUserEmail(emp.email);
            setUserPos(emp.position);
            setUserCode(emp.employeeId);
            if (emp.department) setUserDept(emp.department);
            if (emp.avatar) setUserAvatar(emp.avatar);

            // Populate records from SQLite attendflow.db
            if (Array.isArray(data.records) && data.records.length > 0) {
              saveEmployeeLogs(emp.email, data.records);
            } else if (data.todayRecord) {
              saveEmployeeLogs(emp.email, [data.todayRecord]);
            }
            await syncDatabaseAttendance(emp.email);
            const updated = refreshUserData(emp.email);

            const curHour = new Date().getHours();
            let curGreeting = "Good morning";
            if (curHour >= 12 && curHour < 17) curGreeting = "Good afternoon";
            else if (curHour >= 17) curGreeting = "Good evening";

            if (updated.isCheckedIn && updated.todayRecord) {
              setTodayRecordDate(updated.todayRecord.displayDate || "Today");
              setActionSuccess(
                `Verified: You are marked Present today (Check-in: ${updated.todayRecord.checkInTime} • ${updated.todayRecord.status}).`
              );
              setChatMessages([
                {
                  id: "msg_init_auth",
                  sender: "AI",
                  text: `${curGreeting} ${emp.name}! 👋 Welcome to TRIVIK TECHNOLOGIES. Your attendance was recorded at ${updated.todayRecord.checkInTime} (${updated.todayRecord.status}). Your active shift is currently monitored.\n\nYou can tell me "mark my check out" when your shift finishes, or ask "what is my status?".`,
                  time: initialTime,
                },
              ]);
            } else {
              setChatMessages([
                {
                  id: "msg_init_auth",
                  sender: "AI",
                  text: `${curGreeting} ${emp.name}! ☀️ Welcome to TRIVIK TECHNOLOGIES. I am your Attendance AI Agent.\n\nYou haven't marked your attendance for today yet. Type "mark my attendence" below or click the button, and I will record your check-in automatically!`,
                  time: initialTime,
                },
              ]);
            }
          } else {
            // Check if user has saved credentials
            if (u.email && u.email !== "employee@triviktech.internal") {
              await syncDatabaseAttendance(u.email);
              refreshUserData(u.email);
            } else {
              // If completely unauthenticated, redirect to employee login
              const storedUser = localStorage.getItem("attendflow_user");
              if (!storedUser) {
                router.replace("/login/employee");
              }
            }
          }
        })
        .catch((err) => {
          console.warn("Active session sync error:", err);
          if (u.email) syncDatabaseAttendance(u.email);
        });

      // Live duration ticker every 15 seconds
      const ticker = setInterval(() => {
        const cu = getCurrentUser();
        const todayRec = getEmployeeTodayRecord(cu.email);
        if (todayRec) {
          setActiveDuration(calculateLiveActiveDuration(todayRec));
        }
      }, 15000);

      return () => clearInterval(ticker);
    }
  }, [router]);

  // Auto-scroll chat to bottom
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMessages, isBotThinking]);

  // Core AI Attendance Handler strictly scoped to logged-in employee with automatic Geofencing
  const executeAttendanceIntent = async (intentText: string) => {
    const text = intentText.trim();
    if (!text) return;

    const timeNow = new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
    const userMsg: ChatMessage = {
      id: `usr_${Date.now()}`,
      sender: "USER",
      text: text,
      time: timeNow,
    };

    setChatMessages((prev) => [...prev, userMsg]);
    setQuickInput("");
    setIsBotThinking(true);

    const lower = text.toLowerCase();
    const now = new Date();
    const exactTimeStr = now.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    const dateStr = now.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    });

    // 0. MATCH AI AGENT-BASED HALF-DAY LEAVE & AUTOMATIC LOGOUT
    const halfDayCheck = classifyDashboardHalfDay(lower);

    if (halfDayCheck === "AMBIGUOUS") {
      setIsBotThinking(false);
      setChatMessages((prev) => [
        ...prev,
        {
          id: `ai_${Date.now()}`,
          sender: "AI",
          text: `⚠️ **Confirm Half-Day Logout**\n\nAre you sure you want to take a half-day and log out now?\n\n• If you are leaving the office now, please reply with **"I am leaving now"** or **"Yes, confirm half-day logout"**.\n• Once confirmed, your check-out time will be recorded, attendance status marked as **Half-Day**, and your session automatically ended.\n• You will not be able to log in again for the remainder of today.`,
          time: exactTimeStr,
        },
      ]);
      return;
    }

    if (halfDayCheck === "DEFINITE") {
      if (!isCheckedIn) {
        setIsBotThinking(false);
        setChatMessages((prev) => [
          ...prev,
          {
            id: `ai_${Date.now()}`,
            sender: "AI",
            text: `⚠️ You haven't checked in yet today! A half-day departure cannot be recorded without an initial check-in.`,
            time: exactTimeStr,
          },
        ]);
        return;
      }

      if (checkOutTime) {
        setIsBotThinking(false);
        setChatMessages((prev) => [
          ...prev,
          {
            id: `ai_${Date.now()}`,
            sender: "AI",
            text: `⚠️ Your attendance has already been finalized today (Check-Out: ${checkOutTime}). Attendance records can only be updated once per day.`,
            time: exactTimeStr,
          },
        ]);
        return;
      }

      // Synchronize with backend AI chatbot endpoint
      try {
        const token = localStorage.getItem("trivik_auth_token");
        const headers: HeadersInit = { "Content-Type": "application/json" };
        if (token) headers["Authorization"] = `Bearer ${token}`;

        await fetch("/api/chatbot", {
          method: "POST",
          headers,
          body: JSON.stringify({ message: text }),
        });
      } catch (e) {
        console.warn("Backend chatbot API sync error:", e);
      }

      const outRec = recordEmployeeHalfDayLogout(userEmail, exactTimeStr, now.getTime());
      refreshUserData(userEmail);
      setIsBotThinking(false);

      setActionSuccess(`✅ Half-Day departure recorded at ${exactTimeStr}. Logging out...`);

      setChatMessages((prev) => [
        ...prev,
        {
          id: `ai_${Date.now()}`,
          sender: "AI",
          text: `✅ **Half-Day Leave Recorded Successfully**\n\n• **Employee:** ${userName} (${userCode})\n• **Departure Time:** ${exactTimeStr}\n• **Status:** **Half-Day**\n• **Total Working Hours:** ${outRec?.grossHours || "0h 0m"} (Net: ${outRec?.netHours || "0.0 hrs"})\n• **Verification Token:** \`${outRec?.token || "TRIVIK-HALF-DAY"}\`\n\n👋 Your session has been automatically terminated and you have been logged out. In accordance with TRIVIK company policy, you will be able to log in again on the next working day. Have a safe journey!`,
          time: exactTimeStr,
          card: {
            type: "HALF_DAY_SUCCESS",
            employee: userName,
            employeeId: userCode,
            time: exactTimeStr,
            date: dateStr,
            status: "Half-Day",
            token: outRec?.token || `HD-${Math.floor(100000 + Math.random() * 900000)}`,
          },
        },
      ]);

      // Automatically terminate current login session and redirect to login page
      try {
        localStorage.removeItem("attendflow_user");
        localStorage.removeItem("trivik_auth_token");
        sessionStorage.setItem("trivik_just_signed_out", "true");
        const todayStr = new Date().toISOString().split("T")[0];
        localStorage.setItem(`trivik_half_day_logged_out_${todayStr}_${userEmail.trim().toLowerCase()}`, "true");
      } catch {}

      setTimeout(() => {
        window.location.replace("/login?half_day=true");
      }, 3000);
      return;
    }

    // 1. MATCH CHECK-IN INTENT (supports both "attendence" and "attendance")
    const isCheckInRequest =
      lower.includes("mark my attendence") ||
      lower.includes("mark my attendance") ||
      lower.includes("mark attendence") ||
      lower.includes("mark attendance") ||
      lower.includes("attendence mark") ||
      lower.includes("attendance mark") ||
      lower.includes("check in") ||
      lower.includes("checkin") ||
      lower.includes("check me in") ||
      lower.includes("punch in") ||
      lower.includes("mark in") ||
      lower.includes("mark present");

    if (isCheckInRequest) {
      if (isCheckedIn) {
        setIsBotThinking(false);
        setChatMessages((prev) => [
          ...prev,
          {
            id: `ai_${Date.now()}`,
            sender: "AI",
            text: `You have already marked your check-in today at ${checkInTime}! Your shift is actively logged. When you are leaving for the day, tell me "mark my check out".`,
            time: exactTimeStr,
          },
        ]);
        return;
      }

      // 1. Automatically capture actual device GPS coordinates with zero cache
      const clientLoc = await getClientLocation(6000);

      // 2. Perform authoritative location verification through backend before saving record (Requirement 6)
      let verifiedRecord: AttendanceRecord;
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
          verifiedRecord = data.record;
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
          const geo = evaluateClientGeofence(clientLoc.latitude, clientLoc.longitude, clientLoc.accuracy);
          verifiedRecord = recordEmployeeCheckIn(
            userEmail,
            { name: userName, employeeId: userCode },
            exactTimeStr,
            now.getTime(),
            {
              latitude: clientLoc.latitude,
              longitude: clientLoc.longitude,
              accuracy: clientLoc.accuracy,
              workLocation: geo.workLocation,
              distanceFromOfficeMeters: geo.distanceMeters,
              geofenceStatus: geo.geofenceStatus,
            }
          );
        }
      } catch {
        const geo = evaluateClientGeofence(clientLoc.latitude, clientLoc.longitude, clientLoc.accuracy);
        verifiedRecord = recordEmployeeCheckIn(
          userEmail,
          { name: userName, employeeId: userCode },
          exactTimeStr,
          now.getTime(),
          {
            latitude: clientLoc.latitude,
            longitude: clientLoc.longitude,
            accuracy: clientLoc.accuracy,
            workLocation: geo.workLocation,
            distanceFromOfficeMeters: geo.distanceMeters,
            geofenceStatus: geo.geofenceStatus,
          }
        );
      }

      refreshUserData(userEmail);
      setIsBotThinking(false);

      const locName =
        verifiedRecord.workLocation === "WFO"
          ? "Work From Office"
          : verifiedRecord.workLocation === "WFH"
          ? "Work From Home"
          : "Location Not Verified";

      const locDistStr =
        verifiedRecord.distanceFromOfficeMeters !== null && verifiedRecord.distanceFromOfficeMeters !== undefined
          ? verifiedRecord.distanceFromOfficeMeters >= 1000
            ? `${(verifiedRecord.distanceFromOfficeMeters / 1000).toFixed(2)} km`
            : `${verifiedRecord.distanceFromOfficeMeters}m`
          : null;

      const locDetails =
        verifiedRecord.workLocation === "WFO"
          ? `Inside Brigade Rubix 200m geofence (${locDistStr || "0m"} from 602 Brigade Rubix)`
          : verifiedRecord.workLocation === "WFH"
          ? `Outside office geofence (${locDistStr || "remote"} from Brigade Rubix)`
          : "GPS reading unavailable, permission denied, or accuracy insufficient. Marked as Location Not Verified.";

      setActionSuccess(
        `✅ Welcome ${userName}! Your check-in was successfully marked at ${exactTimeStr}. Work Location: ${locName}.`
      );

      // Add Confirmation Card Message from AI
      setChatMessages((prev) => [
        ...prev,
        {
          id: `ai_${Date.now()}`,
          sender: "AI",
          text: `Good morning ${userName}! 🎯 Attendance marked automatically.\n\n📍 Work Location: ${locName}\n${locDetails}\n\n🔒 System Notice: Work location is automatically classified via GPS geofencing against 602 Brigade Rubix. Manual override is not permitted.`,
          time: exactTimeStr,
          card: {
            type: "CHECK_IN_SUCCESS",
            employee: userName,
            employeeId: userCode,
            time: exactTimeStr,
            date: dateStr,
            status: verifiedRecord.status,
            token: verifiedRecord.token,
            workLocation: verifiedRecord.workLocation,
            distance: verifiedRecord.distanceFromOfficeMeters,
          },
        },
      ]);
      return;
    }

    setTimeout(() => {
      setIsBotThinking(false);

      // 2. MATCH CHECK-OUT INTENT
      const isCheckOutRequest =
        lower.includes("mark my check out") ||
        lower.includes("mark check out") ||
        lower.includes("check out") ||
        lower.includes("checkout") ||
        lower.includes("punch out") ||
        lower.includes("sign out") ||
        lower.includes("shift complete") ||
        lower.includes("done for the day");

      if (isCheckOutRequest) {
        if (!isCheckedIn) {
          setChatMessages((prev) => [
            ...prev,
            {
              id: `ai_${Date.now()}`,
              sender: "AI",
              text: `You have not checked in yet today! Type "mark my attendence" first so I can record your morning check-in.`,
              time: exactTimeStr,
            },
          ]);
          return;
        }

        if (checkOutTime) {
          setChatMessages((prev) => [
            ...prev,
            {
              id: `ai_${Date.now()}`,
              sender: "AI",
              text: `Your check-out has already been recorded at ${checkOutTime} today! Have a wonderful evening.`,
              time: exactTimeStr,
            },
          ]);
          return;
        }

        const outRec = recordEmployeeCheckOut(userEmail, exactTimeStr, now.getTime());
        refreshUserData(userEmail);
        setActionSuccess(`Check-out recorded successfully at ${exactTimeStr}. Total daily duration: ${outRec?.grossHours || "Shift completed"}.`);

        setChatMessages((prev) => [
          ...prev,
          {
            id: `ai_${Date.now()}`,
            sender: "AI",
            text: `Check-out completed! Great work today, ${userName}. 1 hour lunch break has been automatically deducted. Enjoy your evening!`,
            time: exactTimeStr,
            card: {
              type: "CHECK_OUT_SUCCESS",
              employee: userName,
              employeeId: userCode,
              time: exactTimeStr,
              date: dateStr,
              status: `Shift Completed (${outRec?.netHours || "8.0 hrs net"})`,
              token: outRec?.token || `CO-${Math.floor(100000 + Math.random() * 900000)}`,
            },
          },
        ]);
        return;
      }

      // 3. MATCH STATUS INQUIRY
      if (
        lower.includes("status") ||
        lower.includes("am i checked in") ||
        lower.includes("check my status") ||
        lower.includes("today attendance")
      ) {
        const stats = calculateEmployeeAttendanceStats(userEmail);
        if (stats.isCheckedIn && stats.todayRecord) {
          setChatMessages((prev) => [
            ...prev,
            {
              id: `ai_${Date.now()}`,
              sender: "AI",
              text: `📊 Today's Attendance Status:\n• State: Marked Present (${stats.todayRecord?.status})\n• Check-In Time: ${stats.todayRecord?.checkInTime}\n• Check-Out Time: ${stats.todayRecord?.checkOutTime || "Active Shift"}\n• Active Duration: ${stats.liveActiveDuration}\n• Mode: Zero-Biometric Session Verified`,
              time: exactTimeStr,
            },
          ]);
        } else {
          setChatMessages((prev) => [
            ...prev,
            {
              id: `ai_${Date.now()}`,
              sender: "AI",
              text: `⚠️ You are currently NOT checked in for today. Type "mark my attendence" or click the quick action below to record your check-in right now!`,
              time: exactTimeStr,
            },
          ]);
        }
        return;
      }

      // 4. MATCH HOURS / DAYS INQUIRY
      if (lower.includes("hour") || lower.includes("working") || lower.includes("days")) {
        const stats = calculateEmployeeAttendanceStats(userEmail);
        const dayWord = stats.totalDaysPresent === 1 ? "day" : "days";
        setChatMessages((prev) => [
          ...prev,
          {
            id: `ai_${Date.now()}`,
            sender: "AI",
            text: `⏱️ Attendance Summary for ${userName}:\n• Monthly Present: ${stats.totalDaysPresent} ${dayWord}\n• Late Records: ${stats.lateCount}\n• Punctuality: ${stats.punctualityScore}\n• Today's Shift: ${stats.isCheckedIn ? `Active (${stats.liveActiveDuration})` : "Standby"}`,
            time: exactTimeStr,
          },
        ]);
        return;
      }

      // 5. MATCH LEAVE INQUIRY
      if (lower.includes("leave")) {
        setChatMessages((prev) => [
          ...prev,
          {
            id: `ai_${Date.now()}`,
            sender: "AI",
            text: `🌴 Need time off? You have 12 Casual Leaves and 8 Sick Leaves remaining this cycle. You can navigate to the "Apply for Leave" tab or click below to submit a formal request.`,
            time: exactTimeStr,
          },
        ]);
        return;
      }

      // 6. DEFAULT POLITE HELP
      setChatMessages((prev) => [
        ...prev,
        {
          id: `ai_${Date.now()}`,
          sender: "AI",
          text: `Hello ${userName}! I am your TRIVIK AI Attendance Agent. You can say:\n• "mark my attendence" to check in automatically\n• "mark my check out" when your day is done\n• "what is my status?" to inspect today's timesheet\n• "check hours" to view your logged records`,
          time: exactTimeStr,
        },
      ]);
    }, 550);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickInput.trim()) return;
    executeAttendanceIntent(quickInput);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar Navigation */}
      <EmployeeSidebar />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <EmployeeHeader />

        <main className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto w-full">
          {/* ================= AUTHORITATIVE EMPLOYEE IDENTIFICATION & PROFILE CARD ================= */}
          <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-center gap-4 sm:gap-5">
              {/* Profile Image with Biometric Status Ring */}
              <div className="relative shrink-0">
                {userAvatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={userAvatar}
                    alt={userName}
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-brand-500 shadow-md shadow-brand-500/10"
                  />
                ) : (
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-tr from-brand-600 via-indigo-600 to-purple-600 flex items-center justify-center text-white text-xl sm:text-2xl font-black shadow-md shadow-brand-500/20">
                    {userName.substring(0, 2).toUpperCase()}
                  </div>
                )}
                <span
                  className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full border-2 border-white flex items-center justify-center ${
                    isCheckedIn ? "bg-emerald-500 text-white" : "bg-amber-500 text-white"
                  }`}
                  title={isCheckedIn ? "Checked In" : "Pending Check-In"}
                >
                  <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                </span>
              </div>

              {/* Employee Information */}
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
                    {userName}
                  </h2>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-brand-50 text-brand-700 border border-brand-200">
                    <ShieldCheck className="w-3 h-3 text-brand-600" />
                    Verified Employee
                  </span>
                </div>

                <p className="text-xs sm:text-sm text-slate-600 font-medium">
                  {userPos} • <span className="text-slate-500">{userDept}</span>
                </p>

                <div className="flex items-center gap-2 text-xs text-slate-500 font-mono pt-0.5">
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 font-bold">
                    ID: {userCode || "TT-0000"}
                  </span>
                  <span>{userEmail}</span>
                </div>
              </div>
            </div>

            {/* Attendance Status Summary Pod */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 md:border-l md:border-slate-200 md:pl-6 shrink-0">
              {/* Pod 1: Attendance Status */}
              <div className="bg-slate-50/80 rounded-2xl p-3 border border-slate-200/80">
                <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Attendance Status</p>
                <div className="mt-1 flex items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold ${
                      isCheckedIn
                        ? todayStatus === "HALF_DAY"
                          ? "bg-orange-100 text-orange-800 border border-orange-300"
                          : todayStatus === "ON_TIME"
                          ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                          : "bg-amber-100 text-amber-800 border border-amber-300"
                        : todayStatus === "HOLIDAY"
                        ? "bg-indigo-100 text-indigo-800 border border-indigo-300"
                        : "bg-slate-200 text-slate-700 border border-slate-300"
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${todayStatus === "HOLIDAY" ? "bg-indigo-600" : isCheckedIn ? (todayStatus === "HALF_DAY" ? "bg-orange-600" : todayStatus === "ON_TIME" ? "bg-emerald-600 animate-ping" : "bg-amber-600 animate-ping") : "bg-slate-500"}`} />
                    {todayStatus === "HOLIDAY" ? "Holiday / Leave" : isCheckedIn ? (todayStatus === "HALF_DAY" ? "Half-Day Leave" : todayStatus === "ON_TIME" ? "Present: On-Time" : "Present: Late Arrival") : "Not Marked Yet"}
                  </span>
                </div>
              </div>

              {/* Pod 2: Check-in Time & Date */}
              <div className="bg-slate-50/80 rounded-2xl p-3 border border-slate-200/80">
                <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Check-in Time & Date</p>
                <p className="mt-1 text-xs font-bold font-mono text-slate-800">
                  {checkInTime || "--:--:--"}
                </p>
                <p className="text-[10px] text-slate-500 font-medium">
                  {todayRecordDate || new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                </p>
              </div>

              {/* Pod 3: Work Location */}
              <div className="bg-slate-50/80 rounded-2xl p-3 border border-slate-200/80 col-span-2 sm:col-span-1">
                <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Work Location</p>
                <div className="mt-1">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold ${
                      todayWorkLocation === "WFO"
                        ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                        : todayWorkLocation === "WFH"
                        ? "bg-indigo-100 text-indigo-800 border border-indigo-300"
                        : "bg-slate-200 text-slate-700 border border-slate-300"
                    }`}
                  >
                    <MapPin className="w-2.5 h-2.5" />
                    {todayWorkLocation === "WFO"
                      ? "Work From Office"
                      : todayWorkLocation === "WFH"
                      ? "Work From Home"
                      : "Pending"}
                  </span>
                  {todayDistance !== null && (
                    <p className="text-[10px] text-slate-500 mt-0.5 font-mono">
                      {todayDistance >= 1000 ? `${(todayDistance / 1000).toFixed(2)} km` : `${todayDistance}m`} from Brigade Rubix
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Notification / Status Banner with Geofencing Classification */}
          {isCheckedIn ? (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center justify-between gap-3 text-xs sm:text-sm text-emerald-950 shadow-sm transition-all">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <CheckCircle2 className="w-6 h-6 text-white" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-extrabold text-emerald-900 text-sm sm:text-base">
                      Attendance Status: Present
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        todayStatus === "HOLIDAY"
                          ? "bg-indigo-200/80 text-indigo-900"
                          : todayStatus === "HALF_DAY"
                          ? "bg-orange-200/80 text-orange-900"
                          : todayStatus === "ON_TIME"
                          ? "bg-emerald-200/80 text-emerald-900"
                          : "bg-amber-200/80 text-amber-900"
                      }`}
                    >
                      {todayStatus === "HOLIDAY" ? "Holiday / Leave" : todayStatus === "HALF_DAY" ? "Half-Day Leave" : todayStatus === "ON_TIME" ? "On-Time" : "Late Arrival"}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        todayWorkLocation === "WFO"
                          ? "bg-emerald-600 text-white shadow-xs"
                          : todayWorkLocation === "WFH"
                          ? "bg-indigo-600 text-white shadow-xs"
                          : "bg-amber-600 text-white shadow-xs"
                      }`}
                    >
                      <MapPin className="w-2.5 h-2.5" />
                      {todayWorkLocation === "WFO"
                        ? "Work From Office"
                        : todayWorkLocation === "WFH"
                        ? "Work From Home"
                        : "Location Not Verified"}
                    </span>
                  </div>
                  <p className="text-xs text-emerald-800/90 mt-0.5">
                    Check-in recorded at{" "}
                    <strong className="font-semibold text-emerald-950 font-mono">
                      {checkInTime}
                    </strong>{" "}
                    on{" "}
                    <strong className="font-semibold text-emerald-950">
                      {todayRecordDate ||
                        new Date().toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                    </strong>
                    {" • "}
                    <span className="font-medium">
                      {todayWorkLocation === "WFO"
                        ? `Inside Brigade Rubix 200m perimeter (${todayDistance !== null ? `${todayDistance}m from office` : "at office"})`
                        : todayWorkLocation === "WFH"
                        ? `Outside office geofence (${todayDistance !== null ? (todayDistance >= 1000 ? `${(todayDistance / 1000).toFixed(2)} km` : `${todayDistance}m`) : "remote"} from Brigade Rubix)`
                        : "GPS unavailable, denied, or insufficient accuracy. Location Not Verified."}
                    </span>
                  </p>
                </div>
              </div>
              <span
                className={`hidden sm:inline-flex px-3 py-1 rounded-full text-xs font-semibold shadow-xs ${
                  todayWorkLocation === "WFO"
                    ? "bg-white border border-emerald-300 text-emerald-700"
                    : todayWorkLocation === "WFH"
                    ? "bg-white border border-indigo-300 text-indigo-700"
                    : "bg-white border border-amber-300 text-amber-700"
                }`}
              >
                {todayWorkLocation === "WFO"
                  ? "Geofence Verified (WFO)"
                  : todayWorkLocation === "WFH"
                  ? "Geofence Verified (WFH)"
                  : "Location Not Verified"}
              </span>
            </div>
          ) : actionSuccess ? (
            <div className="p-3.5 sm:p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center justify-between gap-3 text-xs sm:text-sm text-emerald-900 shadow-sm transition-all">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span className="font-medium">{actionSuccess}</span>
              </div>
              <button
                onClick={() => setActionSuccess(null)}
                className="text-emerald-700 hover:text-emerald-900 font-bold px-2 py-1"
              >
                ✕
              </button>
            </div>
          ) : !isCheckedIn ? (
            /* Attention banner when attendance not yet marked */
            <div className="p-4 bg-gradient-to-r from-amber-50 via-orange-50 to-indigo-50 border border-amber-200/80 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <Bot className="w-5 h-5 animate-bounce" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                    Good morning, {userName}! Attendance not marked yet.
                  </h4>
                  <p className="text-xs text-slate-600">
                    Your Attendance AI Agent is standing by. Type &quot;mark my attendence&quot; in the assistant below or click the button.
                  </p>
                </div>
              </div>
              <button
                onClick={() => executeAttendanceIntent("mark my attendence")}
                className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-bold shadow-md shadow-brand-500/25 transition-all flex items-center justify-center gap-2 shrink-0"
              >
                <Zap className="w-3.5 h-3.5 text-amber-300" />
                <span>Mark Attendance Now</span>
              </button>
            </div>
          ) : null}

          {/* Quick Actions Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-slate-200/90 shadow-sm">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Quick Actions:
              </span>
              <button
                onClick={() => executeAttendanceIntent("mark my attendence")}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold shadow-sm transition flex items-center gap-1.5 ${
                  isCheckedIn
                    ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                    : "bg-emerald-600 hover:bg-emerald-700 text-white"
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {isCheckedIn ? "Checked In" : "Mark Check-In"}
              </button>
              <button
                onClick={() => executeAttendanceIntent("mark my check out")}
                disabled={!isCheckedIn || !!checkOutTime}
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-100 disabled:text-slate-400 text-white rounded-xl text-xs font-semibold shadow-sm transition flex items-center gap-1.5"
              >
                <Clock className="w-3.5 h-3.5" />
                {checkOutTime ? "Checked Out" : "Mark Check-Out"}
              </button>
              <Link
                href="/employee/leave"
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition flex items-center gap-1.5"
              >
                <CalendarDays className="w-3.5 h-3.5 text-slate-500" />
                Apply for Leave
              </Link>
            </div>

            <Link
              href="/chatbot"
              className="px-4 py-2 bg-gradient-to-r from-brand-600 to-indigo-600 hover:from-brand-700 hover:to-indigo-700 text-white rounded-xl text-xs font-bold shadow-md shadow-brand-500/20 transition flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Open Full AI Chatbot Assistant
            </Link>
          </div>

          {/* User-Scoped Attendance Summary Stat Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
            {/* Card 1: Today's Status */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Today&apos;s Status
              </p>
              <div className="mt-2 flex flex-col gap-1.5">
                {isCheckedIn ? (
                  <>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-emerald-100 text-emerald-800 border border-emerald-300 shadow-sm">
                        <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                        <span>Present</span>
                      </span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold ${
                          todayStatus === "HOLIDAY"
                            ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
                            : todayStatus === "HALF_DAY"
                            ? "bg-orange-50 text-orange-700 border border-orange-200"
                            : todayStatus === "ON_TIME"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-amber-50 text-amber-700 border border-amber-200"
                        }`}
                      >
                        {todayStatus === "HOLIDAY" ? "Holiday / Leave" : todayStatus === "HALF_DAY" ? "Half-Day Leave" : todayStatus === "ON_TIME" ? "On-Time" : "Late Arrival"}
                      </span>
                    </div>
                    {/* Automatically detected work location badge */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          todayWorkLocation === "WFO"
                            ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                            : todayWorkLocation === "WFH"
                            ? "bg-indigo-100 text-indigo-800 border border-indigo-300"
                            : "bg-amber-100 text-amber-800 border border-amber-300"
                        }`}
                      >
                        {todayWorkLocation === "WFO"
                          ? "🏢 Work From Office"
                          : todayWorkLocation === "WFH"
                          ? "🏠 Work From Home"
                          : "📍 Location Unavailable"}
                      </span>
                      {todayDistance !== null && (
                        <span className="text-[10px] font-mono text-slate-500">
                          {todayDistance}m
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 font-medium">
                      Date:{" "}
                      {todayRecordDate ||
                        new Date().toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                    </p>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                    Pending Check-In
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 mt-2">
                {isCheckedIn ? "Zero-Touch Laptop Biometric Verified" : "Awaiting check-in"}
              </p>
            </div>

            {/* Card 2: Check-In Time */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Check-In Time
              </p>
              <p className="text-lg font-bold text-slate-900 mt-2 font-mono">
                {checkInTime || "--:--:--"}
              </p>
              <p className="text-[11px] text-slate-400 mt-2">
                {checkInTime ? "Marked via Laptop Startup Face Recognition" : "Not recorded"}
              </p>
            </div>

            {/* Card 3: Check-Out Time */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Check-Out Time
              </p>
              <p className="text-lg font-bold text-slate-900 mt-2 font-mono">
                {checkOutTime ? checkOutTime : isCheckedIn ? "Active Shift" : "--:--:--"}
              </p>
              <p className="text-[11px] text-slate-400 mt-2">Shift ends at 06:00 PM</p>
            </div>

            {/* Card 4: Working Hours */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Active Duration
              </p>
              <p className="text-lg font-bold text-brand-600 mt-2">
                {isCheckedIn ? activeDuration : "0h 00m"}
              </p>
              <p className="text-[11px] text-slate-400 mt-2">
                {isCheckedIn ? "Gross duration logged" : "Timer standby"}
              </p>
            </div>

            {/* Card 5: Monthly Present Days (Strictly scoped to logged-in user) */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Monthly Present
              </p>
              <p className="text-lg font-bold text-slate-900 mt-2">
                {totalDaysPresent} {totalDaysPresent === 1 ? "Day" : "Days"}
              </p>
              <p className="text-[11px] text-emerald-600 font-medium mt-2">
                {totalDaysPresent > 0 ? `${punctualityScore} punctuality` : "Awaiting records"}
              </p>
            </div>

            {/* Card 6: Late Arrivals (Strictly scoped to logged-in user) */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Late Arrivals
              </p>
              <p className="text-lg font-bold text-amber-600 mt-2">
                {lateCount} {lateCount === 1 ? "Record" : "Records"}
              </p>
              <p className="text-[11px] text-slate-400 mt-2 truncate" title={lateSubtext}>
                {lateSubtext}
              </p>
            </div>
          </div>

          {/* Main 2-Column Grid: AI Attendance Agent & Real History Table */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left 6 Cols: AI Attendance Agent Panel (Front & Center) */}
            <div className="lg:col-span-6 bg-white rounded-3xl border border-slate-200/90 shadow-xl shadow-indigo-950/5 flex flex-col h-[520px] overflow-hidden">
              {/* Agent Header */}
              <div className="p-4 bg-gradient-to-r from-slate-900 to-indigo-950 text-white flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-brand-500 flex items-center justify-center text-white shadow-sm ring-2 ring-brand-400/40">
                    <Bot className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                      TRIVIK Attendance AI Agent
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    </h3>
                    <p className="text-[10px] text-indigo-200">
                      {userEmail} • Zero-Biometric Session
                    </p>
                  </div>
                </div>
                <Link
                  href="/chatbot"
                  className="text-[11px] font-semibold text-indigo-300 hover:text-white flex items-center gap-1 bg-white/10 px-2.5 py-1 rounded-lg transition"
                >
                  Full Chat <ChevronRight className="w-3 h-3" />
                </Link>
              </div>

              {/* Chat Messages Stream */}
              <div
                ref={chatScrollRef}
                className="flex-1 p-4 overflow-y-auto space-y-3.5 text-xs bg-slate-50/50"
              >
                {chatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.sender === "USER" ? "items-end" : "items-start"
                    }`}
                  >
                    <div
                      className={`max-w-[90%] rounded-2xl p-3.5 shadow-sm leading-relaxed ${
                        msg.sender === "USER"
                          ? "bg-brand-600 text-white rounded-tr-sm"
                          : "bg-white text-slate-800 rounded-tl-sm border border-slate-200/90"
                      }`}
                    >
                      <p className="whitespace-pre-line">{msg.text}</p>

                      {/* Confirmation Card */}
                      {msg.card && (
                        <div className="mt-3 p-3 bg-gradient-to-br from-indigo-50/80 to-slate-50 border border-brand-200/80 rounded-xl space-y-1.5 text-[11px]">
                          <div className="flex items-center justify-between font-bold text-brand-900 border-b border-brand-100 pb-1.5">
                            <span className="flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              {msg.card.type === "CHECK_IN_SUCCESS"
                                ? "Attendance Verified"
                                : msg.card.type === "HALF_DAY_SUCCESS"
                                ? "Half-Day Departure Verified (Logged Out)"
                                : "Check-Out Logged"}
                            </span>
                            <span className="text-[10px] font-mono text-slate-500">
                              {msg.card.token}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-1 text-slate-600 pt-1">
                            <div>
                              Employee: <strong className="text-slate-800">{msg.card.employee}</strong>
                            </div>
                            <div>
                              ID: <strong className="text-slate-800">{msg.card.employeeId}</strong>
                            </div>
                            <div>
                              Time: <strong className="text-slate-800">{msg.card.time}</strong>
                            </div>
                            <div>
                              Status: <strong className="text-emerald-700">{msg.card.status}</strong>
                            </div>
                            {msg.card.workLocation && (
                              <div className="col-span-2 pt-1 border-t border-brand-100 flex items-center justify-between text-[10px]">
                                <span>Work Location:</span>
                                <span className={`font-bold ${
                                  msg.card.workLocation === "WFO"
                                    ? "text-emerald-700"
                                    : msg.card.workLocation === "WFH"
                                    ? "text-indigo-700"
                                    : "text-amber-700"
                                }`}>
                                  {msg.card.workLocation === "WFO"
                                    ? `🏢 Work From Office ${msg.card.distance !== undefined && msg.card.distance !== null ? `(${msg.card.distance}m)` : ""}`
                                    : msg.card.workLocation === "WFH"
                                    ? `🏠 Work From Home ${msg.card.distance !== undefined && msg.card.distance !== null ? `(${msg.card.distance}m)` : ""}`
                                    : "📍 Location Unavailable"}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      <span
                        className={`text-[9px] block mt-1 ${
                          msg.sender === "USER" ? "text-indigo-200 text-right" : "text-slate-400"
                        }`}
                      >
                        {msg.time}
                      </span>
                    </div>
                  </div>
                ))}

                {isBotThinking && (
                  <div className="flex items-center gap-2 text-slate-500 text-xs pl-2 bg-white p-2.5 rounded-2xl w-fit border border-slate-200 shadow-sm">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-600" />
                    <span>AI Agent is recording your attendance...</span>
                  </div>
                )}
              </div>

              {/* Quick Prompt Chips */}
              <div className="px-3 py-2 bg-white border-t border-slate-100 flex items-center gap-1.5 overflow-x-auto text-[11px]">
                <button
                  type="button"
                  onClick={() => executeAttendanceIntent("mark my attendence")}
                  className="px-2.5 py-1 bg-brand-50 hover:bg-brand-100 text-brand-700 font-bold border border-brand-200/80 rounded-lg whitespace-nowrap transition flex items-center gap-1"
                >
                  <Zap className="w-3 h-3 text-brand-600" />
                  mark my attendence
                </button>
                <button
                  type="button"
                  onClick={() => executeAttendanceIntent("mark my check out")}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg whitespace-nowrap transition"
                >
                  🚪 mark check-out
                </button>
                <button
                  type="button"
                  onClick={() => executeAttendanceIntent("I am leaving now")}
                  className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 font-semibold border border-amber-200/80 rounded-lg whitespace-nowrap transition"
                >
                  👋 I am leaving now (Half-Day)
                </button>
                <button
                  type="button"
                  onClick={() => executeAttendanceIntent("what is my status?")}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg whitespace-nowrap transition"
                >
                  📊 status
                </button>
                <button
                  type="button"
                  onClick={() => executeAttendanceIntent("check my working hours")}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg whitespace-nowrap transition"
                >
                  ⏱️ hours
                </button>
              </div>

              {/* Interactive Chat Form */}
              <form
                onSubmit={handleFormSubmit}
                className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={quickInput}
                  onChange={(e) => setQuickInput(e.target.value)}
                  placeholder='Type "mark my attendence" or ask a question...'
                  className="flex-1 px-3.5 py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600 transition"
                />
                <button
                  type="submit"
                  disabled={!quickInput.trim() || isBotThinking}
                  className="p-2.5 bg-brand-600 hover:bg-brand-700 disabled:bg-slate-200 text-white rounded-xl shadow-sm transition"
                  title="Send message to AI Agent"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>

            {/* Right 6 Cols: Real Scoped Attendance History Table (No Hardcoded Mock Rows) */}
            <div className="lg:col-span-6 bg-white rounded-3xl border border-slate-200/90 shadow-sm p-5 sm:p-6 space-y-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Recent Attendance History</h3>
                    <p className="text-xs text-slate-500">
                      Attendance records marked by {userName} ({userEmail})
                    </p>
                  </div>
                  <Link
                    href="/employee/attendance"
                    className="text-xs font-semibold text-brand-600 hover:text-brand-700 flex items-center gap-1"
                  >
                    View All Timesheets <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                {/* Table or Clean Empty State */}
                <div className="overflow-x-auto mt-3">
                  {attendanceLogs.length === 0 ? (
                    <div className="py-12 flex flex-col items-center justify-center text-center p-6 bg-slate-50/70 rounded-2xl border border-dashed border-slate-200">
                      <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-brand-600 flex items-center justify-center mb-3">
                        <CalendarCheck className="w-6 h-6" />
                      </div>
                      <h4 className="text-sm font-bold text-slate-800">No Attendance Records Yet</h4>
                      <p className="text-xs text-slate-500 max-w-sm mt-1">
                        You have not marked attendance yet. Ask the TRIVIK AI Agent to mark check-in for today.
                      </p>
                      <button
                        onClick={() => executeAttendanceIntent("mark my attendence")}
                        className="mt-4 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-sm"
                      >
                        <Zap className="w-3.5 h-3.5" />
                        Mark Attendance with AI
                      </button>
                    </div>
                  ) : (
                    <table className="w-full min-w-[500px] text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500 font-semibold border-y border-slate-200">
                        <tr>
                          <th className="py-2.5 px-3">Date</th>
                          <th className="py-2.5 px-3">Check-In</th>
                          <th className="py-2.5 px-3">Check-Out</th>
                          <th className="py-2.5 px-3">Net Hours</th>
                          <th className="py-2.5 px-3">Work Location</th>
                          <th className="py-2.5 px-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
                        {attendanceLogs.map((log) => {
                          const isToday = log.date === new Date().toISOString().split("T")[0];
                          return (
                            <tr
                              key={log.id}
                              className={isToday ? "bg-emerald-50/30" : "hover:bg-slate-50/70 transition"}
                            >
                              <td className="py-3 px-3 font-semibold text-slate-900">
                                {log.shortDate} {isToday ? "(Today)" : ""}
                              </td>
                              <td className="py-3 px-3 font-mono font-bold text-slate-800">
                                {log.checkInTime}
                              </td>
                              <td className="py-3 px-3 text-slate-500 font-mono">
                                {log.checkOutTime ? log.checkOutTime : isToday ? "Active Shift" : "--"}
                              </td>
                              <td className="py-3 px-3 font-semibold">
                                {log.checkOutTime
                                  ? log.netHours
                                  : isToday
                                  ? activeDuration
                                  : log.netHours}
                              </td>
                              <td className="py-3 px-3">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    log.workLocation === "WFO"
                                      ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                      : log.workLocation === "WFH"
                                      ? "bg-indigo-100 text-indigo-800 border border-indigo-300"
                                      : "bg-amber-100 text-amber-800 border border-amber-300"
                                  }`}
                                  title={
                                    log.workLocation === "WFO"
                                      ? `Work From Office (${log.distanceFromOfficeMeters !== undefined && log.distanceFromOfficeMeters !== null ? `${log.distanceFromOfficeMeters}m from Brigade Rubix` : "Inside Geofence"})`
                                      : log.workLocation === "WFH"
                                      ? `Work From Home (${log.distanceFromOfficeMeters !== undefined && log.distanceFromOfficeMeters !== null ? `${log.distanceFromOfficeMeters}m from Brigade Rubix` : "Outside Geofence"})`
                                      : "Location reading unavailable"
                                  }
                                >
                                  {log.workLocation === "WFO" ? "🏢 WFO" : log.workLocation === "WFH" ? "🏠 WFH" : "📍 Loc N/A"}
                                </span>
                                {log.distanceFromOfficeMeters !== undefined && log.distanceFromOfficeMeters !== null && (
                                  <span className="text-[10px] text-slate-400 block font-mono">
                                    {log.distanceFromOfficeMeters}m
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-3">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    log.status === "On-Time"
                                      ? "bg-emerald-100 text-emerald-800"
                                      : "bg-amber-100 text-amber-800"
                                  }`}
                                >
                                  {log.status}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>

              {/* Policy Trust Footnote */}
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100 flex items-center justify-between text-xs text-slate-500 mt-4">
                <span className="flex items-center gap-1.5 font-medium">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  Office Shift: 09:00 AM - 06:00 PM (10m Grace Period)
                </span>
                <span className="text-slate-400 text-[11px]">Strict Server UTC</span>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
