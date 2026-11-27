"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import EmployeeSidebar from "@/components/employee/EmployeeSidebar";
import EmployeeHeader from "@/components/employee/EmployeeHeader";
import { CalendarCheck, ArrowRight } from "lucide-react";

export default function AttendanceHistoryPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/employee/attendance");
  }, [router]);

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <EmployeeSidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <EmployeeHeader />
        <main className="p-6 sm:p-8 space-y-6 max-w-4xl mx-auto w-full flex items-center justify-center min-h-[60vh]">
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm p-8 text-center max-w-lg space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center mx-auto">
              <CalendarCheck className="w-7 h-7" />
            </div>
            <h1 className="text-xl font-bold text-slate-900">
              Personal Attendance History is now in My Attendance
            </h1>
            <p className="text-xs text-slate-500 leading-relaxed">
              Attendance records and timesheets have been unified into your all-in-one <strong>My Attendance</strong> portal.
            </p>
            <div className="pt-2">
              <Link
                href="/employee/attendance"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-semibold shadow-sm transition"
              >
                <span>Go to My Attendance</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
