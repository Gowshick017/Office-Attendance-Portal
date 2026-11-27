"use client";

import { useState, useEffect, useRef } from "react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  X,
  Sparkles,
  Info,
  CalendarCheck,
  Building2,
  Palmtree,
  ArrowRight,
} from "lucide-react";
import {
  getKarnatakaHoliday,
  getKarnatakaHolidaysForMonth,
  isSunday,
  normalizeDateKey,
  KarnatakaHoliday,
} from "@/lib/holidays";

interface HeaderCalendarPopoverProps {
  className?: string;
  showMobileButton?: boolean;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function HeaderCalendarPopover({
  className = "",
  showMobileButton = false,
}: HeaderCalendarPopoverProps) {
  const [isOpen, setIsOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  // Reference today date
  const [today, setToday] = useState<Date>(() => new Date());
  const [currentDateFormatted, setCurrentDateFormatted] = useState("");

  // Viewing month & year
  const [viewYear, setViewYear] = useState<number>(() => new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(() => new Date().getMonth());

  // Selected date key "YYYY-MM-DD"
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    normalizeDateKey(new Date())
  );

  // Initialize and update real-time clock date
  useEffect(() => {
    const now = new Date();
    setToday(now);
    setCurrentDateFormatted(
      now.toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    );
    setSelectedDate(normalizeDateKey(now));
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
  }, []);

  // Handle click outside to close popover
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("touchstart", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  // Navigate to previous month
  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((prev) => prev - 1);
    } else {
      setViewMonth((prev) => prev - 1);
    }
  };

  // Navigate to next month
  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((prev) => prev + 1);
    } else {
      setViewMonth((prev) => prev + 1);
    }
  };

  // Jump to today
  const handleJumpToToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedDate(normalizeDateKey(now));
  };

  // Calendar Grid Calculations
  const daysInCurrentMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const startDayOfWeek = new Date(viewYear, viewMonth, 1).getDay(); // 0 = Sunday
  const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

  // Holidays in current view month
  const monthHolidays = getKarnatakaHolidaysForMonth(viewYear, viewMonth);

  // Check if today has a Karnataka holiday
  const todayKey = normalizeDateKey(today);
  const todayHoliday = getKarnatakaHoliday(todayKey);

  // Check selected date details
  const selectedHoliday = getKarnatakaHoliday(selectedDate);
  const selectedIsSunday = isSunday(selectedDate);

  // Generate calendar cells (42 slots: 6 rows of 7)
  const calendarCells: Array<{
    dateKey: string;
    dayNum: number;
    isCurrentMonth: boolean;
    isPrevMonth: boolean;
    isNextMonth: boolean;
    holiday: KarnatakaHoliday | null;
    isSun: boolean;
    isTodayDate: boolean;
    isSelectedDate: boolean;
  }> = [];

  // 1. Previous month trailing days
  for (let i = startDayOfWeek - 1; i >= 0; i--) {
    const day = daysInPrevMonth - i;
    const prevMonthIdx = viewMonth === 0 ? 11 : viewMonth - 1;
    const prevYear = viewMonth === 0 ? viewYear - 1 : viewYear;
    const mStr = String(prevMonthIdx + 1).padStart(2, "0");
    const dStr = String(day).padStart(2, "0");
    const dateKey = `${prevYear}-${mStr}-${dStr}`;
    const holiday = getKarnatakaHoliday(dateKey);

    calendarCells.push({
      dateKey,
      dayNum: day,
      isCurrentMonth: false,
      isPrevMonth: true,
      isNextMonth: false,
      holiday,
      isSun: isSunday(dateKey),
      isTodayDate: dateKey === todayKey,
      isSelectedDate: dateKey === selectedDate,
    });
  }

  // 2. Current month days
  for (let day = 1; day <= daysInCurrentMonth; day++) {
    const mStr = String(viewMonth + 1).padStart(2, "0");
    const dStr = String(day).padStart(2, "0");
    const dateKey = `${viewYear}-${mStr}-${dStr}`;
    const holiday = getKarnatakaHoliday(dateKey);

    calendarCells.push({
      dateKey,
      dayNum: day,
      isCurrentMonth: true,
      isPrevMonth: false,
      isNextMonth: false,
      holiday,
      isSun: isSunday(dateKey),
      isTodayDate: dateKey === todayKey,
      isSelectedDate: dateKey === selectedDate,
    });
  }

  // 3. Next month leading days to complete 35 or 42 grid
  const remainingSlots = (calendarCells.length > 35 ? 42 : 35) - calendarCells.length;
  for (let day = 1; day <= remainingSlots; day++) {
    const nextMonthIdx = viewMonth === 11 ? 0 : viewMonth + 1;
    const nextYear = viewMonth === 11 ? viewYear + 1 : viewYear;
    const mStr = String(nextMonthIdx + 1).padStart(2, "0");
    const dStr = String(day).padStart(2, "0");
    const dateKey = `${nextYear}-${mStr}-${dStr}`;
    const holiday = getKarnatakaHoliday(dateKey);

    calendarCells.push({
      dateKey,
      dayNum: day,
      isCurrentMonth: false,
      isPrevMonth: false,
      isNextMonth: true,
      holiday,
      isSun: isSunday(dateKey),
      isTodayDate: dateKey === todayKey,
      isSelectedDate: dateKey === selectedDate,
    });
  }

  return (
    <div className={`relative ${className}`} ref={popoverRef}>
      {/* 
        TRIGGER BADGE (Desktop & Tablet)
        Exact design matched to TRIVIK Header date pill with simple click/tap opening
      */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs transition cursor-pointer group focus:outline-none focus:ring-2 focus:ring-brand-500/20 active:scale-95 ${
          isOpen
            ? "bg-brand-50 border-brand-300 text-brand-700 shadow-xs"
            : "bg-slate-100 hover:bg-slate-200/80 border-slate-200 hover:border-brand-300 text-slate-700"
        }`}
        title="Click to open Karnataka Government Holidays Calendar"
        aria-label="Open Karnataka Government Holidays Calendar"
        aria-expanded={isOpen}
      >
        <div className="relative flex items-center justify-center">
          <CalendarIcon
            className={`w-3.5 h-3.5 transition-transform group-hover:scale-110 ${
              isOpen ? "text-brand-600" : "text-brand-600 sm:text-slate-500"
            }`}
          />
          {/* Subtle indicator red dot on icon when viewing a month with Karnataka holidays */}
          {monthHolidays.length > 0 && (
            <span
              className="absolute -top-1 -right-1 w-1.5 h-1.5 rounded-full bg-rose-500 ring-1 ring-white"
              title={`${monthHolidays.length} Karnataka Government Public Holidays in this month`}
            />
          )}
        </div>
        <span className="font-medium text-slate-700 group-hover:text-slate-900 select-none hidden sm:inline">
          {currentDateFormatted || "Wed, Nov 18, 2026"}
        </span>
        <span className="font-medium text-slate-700 group-hover:text-slate-900 select-none sm:hidden text-[11px]">
          {today.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
        </span>
      </button>

      {/* 
        INTERACTIVE CALENDAR POPOVER
        Opens with smooth slide & fade animation, click-outside dismissal
      */}
      {isOpen && (
        <div className="absolute right-0 top-full mt-2 w-[340px] sm:w-[390px] max-w-[calc(100vw-1.5rem)] bg-white rounded-2xl sm:rounded-3xl border border-slate-200/90 shadow-2xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
          {/* Header section with brand accent */}
          <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-brand-950 text-white p-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-white/10 backdrop-blur-sm border border-white/10 flex items-center justify-center text-rose-400">
                <CalendarIcon className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="text-xs font-bold text-white tracking-wide">
                    Karnataka Holidays Calendar
                  </h3>
                  <span className="px-1.5 py-0.2 bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[9px] font-semibold rounded-full">
                    Govt Gazetted
                  </span>
                </div>
                <p className="text-[10px] text-slate-300">
                  Karnataka Public Holidays highlighted with a red dot (🔴)
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition"
              aria-label="Close calendar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Month / Year Navigator Bar */}
          <div className="p-3 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="p-1.5 rounded-xl hover:bg-white hover:shadow-xs border border-transparent hover:border-slate-200 text-slate-600 transition"
                title="Previous Month"
                aria-label="Previous Month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="px-2 font-bold text-xs text-slate-800">
                {MONTH_NAMES[viewMonth]} {viewYear}
              </div>

              <button
                type="button"
                onClick={handleNextMonth}
                className="p-1.5 rounded-xl hover:bg-white hover:shadow-xs border border-transparent hover:border-slate-200 text-slate-600 transition"
                title="Next Month"
                aria-label="Next Month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Quick jump to Today */}
            <button
              type="button"
              onClick={handleJumpToToday}
              className="px-2.5 py-1 text-[11px] font-semibold text-brand-600 hover:text-brand-700 bg-brand-50 hover:bg-brand-100 rounded-lg border border-brand-200 transition"
              title="Jump to Today's Date"
            >
              Today
            </button>
          </div>

          {/* Calendar Grid Container */}
          <div className="p-3 sm:p-4 space-y-2">
            {/* Weekday column headers */}
            <div className="grid grid-cols-7 gap-1 text-center">
              {DAY_NAMES.map((dayName, idx) => (
                <div
                  key={dayName}
                  className={`text-[10px] font-bold uppercase tracking-wider py-1 ${
                    idx === 0 ? "text-amber-600" : "text-slate-400"
                  }`}
                >
                  {dayName}
                </div>
              ))}
            </div>

            {/* 7-column Date Grid */}
            <div className="grid grid-cols-7 gap-1">
              {calendarCells.map((cell) => {
                const isSelected = cell.dateKey === selectedDate;
                const hasGovtHoliday = cell.holiday !== null;

                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() => setSelectedDate(cell.dateKey)}
                    title={
                      cell.holiday
                        ? `🔴 Karnataka Govt Holiday: ${cell.holiday.name}`
                        : cell.isSun
                        ? `Sunday Weekly Off (${cell.dateKey})`
                        : cell.dateKey
                    }
                    className={`h-10 sm:h-11 rounded-xl flex flex-col items-center justify-center relative transition-all text-xs font-semibold group ${
                      !cell.isCurrentMonth
                        ? "text-slate-300 opacity-40 hover:opacity-75"
                        : isSelected
                        ? "bg-brand-600 text-white shadow-md shadow-brand-500/25 scale-[1.03] z-10"
                        : cell.isTodayDate
                        ? "border-2 border-brand-500 bg-brand-50/70 text-brand-700 font-bold"
                        : hasGovtHoliday
                        ? "bg-rose-50/80 border border-rose-200/90 text-rose-900 hover:bg-rose-100"
                        : cell.isSun
                        ? "text-amber-800/80 hover:bg-slate-100"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {/* Day number */}
                    <span className="leading-none text-[11px] sm:text-xs">
                      {cell.dayNum}
                    </span>

                    {/* 
                      RED DOT HIGHLIGHT:
                      Strictly for Karnataka Government Public Holidays only.
                      Sundays without a government holiday do not receive a red dot.
                    */}
                    {hasGovtHoliday && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full mt-1 shrink-0 ${
                          isSelected
                            ? "bg-white ring-1 ring-white/50"
                            : "bg-rose-600 ring-1 ring-rose-200"
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Date Detail Info Card */}
          <div className="px-4 pb-3">
            <div
              className={`p-3 rounded-2xl border transition-all ${
                selectedHoliday
                  ? "bg-rose-50/80 border-rose-200 text-rose-900"
                  : selectedIsSunday
                  ? "bg-amber-50/80 border-amber-200 text-amber-900"
                  : "bg-slate-50 border-slate-200 text-slate-800"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {selectedHoliday ? (
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-600 ring-2 ring-rose-200 shrink-0" />
                  ) : selectedIsSunday ? (
                    <Palmtree className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  ) : (
                    <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  )}
                  <span className="text-[11px] font-bold">
                    {new Date(selectedDate + "T00:00:00").toLocaleDateString("en-US", {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </span>
                </div>

                <span
                  className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                    selectedHoliday
                      ? "bg-rose-200/80 text-rose-800"
                      : selectedIsSunday
                      ? "bg-amber-200/80 text-amber-800"
                      : "bg-slate-200/80 text-slate-700"
                  }`}
                >
                  {selectedHoliday
                    ? "Official Holiday"
                    : selectedIsSunday
                    ? "Sunday Off"
                    : "Working Day"}
                </span>
              </div>

              {selectedHoliday ? (
                <div className="mt-1.5 space-y-0.5">
                  <p className="text-xs font-bold text-rose-950">
                    {selectedHoliday.name}
                  </p>
                  <p className="text-[10px] text-rose-700 leading-tight">
                    Official Karnataka State Government Gazetted Holiday. Automatically marked as Leave/Holiday with zero deduction from leave balance.
                  </p>
                </div>
              ) : selectedIsSunday ? (
                <p className="mt-1 text-[10px] text-amber-800">
                  Official weekly off day. Attendance is not required; voluntary holiday shifts can be checked in.
                </p>
              ) : (
                <p className="mt-1 text-[10px] text-slate-500">
                  Scheduled office working shift (09:00 AM – 06:00 PM with 10 min grace period).
                </p>
              )}
            </div>
          </div>

          {/* Month's Karnataka Holidays Quick Summary */}
          {monthHolidays.length > 0 ? (
            <div className="px-4 pb-3">
              <div className="bg-slate-50/80 rounded-xl p-2.5 border border-slate-100 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                  <span>Holidays in {MONTH_NAMES[viewMonth]}:</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 font-semibold">
                    {monthHolidays.length} {monthHolidays.length === 1 ? "Holiday" : "Holidays"}
                  </span>
                </div>
                <div className="space-y-1 max-h-24 overflow-y-auto pr-1">
                  {monthHolidays.map((h) => {
                    const isHolidaySelected = h.date === selectedDate;
                    const dNum = h.date.split("-")[2];
                    return (
                      <button
                        key={h.date}
                        type="button"
                        onClick={() => setSelectedDate(h.date)}
                        className={`w-full text-left flex items-center justify-between px-2 py-1 rounded-lg text-[10px] transition ${
                          isHolidaySelected
                            ? "bg-rose-100/80 font-bold text-rose-900"
                            : "hover:bg-slate-200/60 text-slate-700"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 truncate">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-600 shrink-0" />
                          <span className="truncate">{h.name}</span>
                        </div>
                        <span className="font-mono text-slate-400 shrink-0 ml-1">
                          {MONTH_NAMES[viewMonth].substring(0, 3)} {dNum}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="px-4 pb-3">
              <div className="bg-slate-50 rounded-xl p-2 text-center text-[10px] text-slate-400 border border-slate-100">
                No Karnataka Government public holidays in {MONTH_NAMES[viewMonth]} {viewYear}.
              </div>
            </div>
          )}

          {/* Legend and Footer */}
          <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-500">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-rose-600" />
                <span>Karnataka Govt Holiday</span>
              </div>
              <div className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full border border-brand-500 bg-brand-50" />
                <span>Today</span>
              </div>
            </div>

            <span className="font-mono text-[9px] text-slate-400">
              TRIVIK Attendance
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
