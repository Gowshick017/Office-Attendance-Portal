import Link from "next/link";
import Image from "next/image";
import Navbar from "@/components/common/Navbar";
import Footer from "@/components/common/Footer";
import {
  Sparkles,
  Bot,
  ShieldCheck,
  Clock,
  CalendarCheck,
  FileSpreadsheet,
  Users,
  CheckCircle2,
  ArrowRight,
  TrendingUp,
  Cpu,
  Lock,
  MessageSquare,
  BarChart3,
  CalendarDays,
  Smartphone,
  AlertTriangle,
  ChevronRight,
  Building2,
  UserPlus,
} from "lucide-react";

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 selection:bg-brand-600 selection:text-white">
      <Navbar />

      {/* Hero Section */}
      <section className="relative pt-16 sm:pt-20 pb-24 overflow-hidden">
        {/* Subtle decorative background gradients */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-[600px] bg-gradient-to-b from-brand-100/50 via-indigo-50/20 to-transparent pointer-events-none -z-10" />
        <div className="absolute top-1/4 right-0 w-96 h-96 bg-brand-300/10 rounded-full blur-3xl pointer-events-none -z-10" />
        <div className="absolute bottom-10 left-10 w-96 h-96 bg-purple-300/10 rounded-full blur-3xl pointer-events-none -z-10" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto space-y-6">
            {/* Official Logo Brand Header */}
            <div className="flex justify-center mb-2">
              <div className="bg-white/95 backdrop-blur-md p-3.5 px-6 rounded-3xl border border-slate-200/90 shadow-lg shadow-indigo-950/5">
                <Image
                  src="/trivik-logo.png"
                  alt="TRIVIK TECHNOLOGIES Logo"
                  width={280}
                  height={85}
                  priority
                  className="object-contain mx-auto"
                />
              </div>
            </div>

            {/* Pill Announcement */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-brand-50 border border-brand-200 text-brand-700 shadow-sm">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>TRIVIK TECHNOLOGY • Official Company Attendance Portal</span>
              <ChevronRight className="w-3.5 h-3.5 text-brand-400" />
            </div>

            {/* Main Heading */}
            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 leading-tight">
              TRIVIK TECHNOLOGY <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-600 via-indigo-600 to-purple-600">
                Attendance Portal
              </span>
            </h1>

            {/* Subtitle */}
            <p className="text-sm sm:text-lg text-slate-600 leading-relaxed max-w-2xl mx-auto">
              Automated corporate attendance tracking powered by conversational AI.
              Employees mark daily check-in, check-out, and submit leave requests seamlessly with zero-biometric session verification.
            </p>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Link
                href="/login/employee"
                className="w-full sm:w-auto px-7 py-3.5 bg-brand-600 hover:bg-brand-700 text-white font-semibold rounded-xl shadow-lg shadow-brand-500/25 hover:shadow-xl hover:shadow-brand-500/35 transition-all flex items-center justify-center gap-2 text-sm"
              >
                <span>Employee Login</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/signup"
                className="w-full sm:w-auto px-7 py-3.5 bg-white hover:bg-slate-100 text-brand-700 font-semibold rounded-xl border border-brand-200 shadow-sm transition-all flex items-center justify-center gap-2 text-sm"
              >
                <UserPlus className="w-4 h-4 text-brand-600" />
                <span>New Employee Sign Up</span>
              </Link>
              <Link
                href="/login/admin"
                className="w-full sm:w-auto px-6 py-3.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 text-sm"
              >
                <Lock className="w-4 h-4 text-slate-400" />
                <span>Admin Portal</span>
              </Link>
            </div>

            {/* Zero-Biometric Trust Callouts */}
            <div className="pt-4 flex flex-wrap items-center justify-center gap-6 text-xs text-slate-500">
              <span className="flex items-center gap-1.5 font-medium text-slate-700">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                No Face Recognition Required
              </span>
              <span className="flex items-center gap-1.5 font-medium text-slate-700">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                No Fingerprint Scanning
              </span>
              <span className="flex items-center gap-1.5 font-medium text-slate-700">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Secure Corporate Email Sign-In
              </span>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
