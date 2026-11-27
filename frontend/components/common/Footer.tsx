import Link from "next/link";
import { Building2, Shield, CheckCircle2 } from "lucide-react";

export default function Footer() {
  return (
    <footer className="bg-slate-900 text-slate-400 border-t border-slate-800 text-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
          {/* Brand info */}
          <div className="md:col-span-1 space-y-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-brand-600 flex items-center justify-center text-white">
                <Building2 className="w-4 h-4" />
              </div>
              <span className="text-base font-black text-white tracking-tight uppercase">
                TRIVIK TECHNOLOGY
              </span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Official company employee attendance monitoring portal. Autonomous AI-powered check-in without facial recognition or fingerprint hardware.
            </p>
            <div className="flex items-center gap-2 text-xs text-emerald-400 font-medium pt-1">
              <CheckCircle2 className="w-4 h-4" />
              Zero-Biometric Compliance Verified
            </div>
          </div>

          {/* Product links */}
          <div>
            <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wider mb-3">Portal Services</h4>
            <ul className="space-y-2 text-xs">
              <li><Link href="/#features" className="hover:text-white transition">Conversational Attendance</Link></li>
              <li><Link href="/#features" className="hover:text-white transition">Real-time Presence Board</Link></li>
              <li><Link href="/#features" className="hover:text-white transition">Automated Absence Sweeper</Link></li>
              <li><Link href="/#features" className="hover:text-white transition">Leave Management System</Link></li>
            </ul>
          </div>

          {/* Access Portals */}
          <div>
            <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wider mb-3">Access Portals</h4>
            <ul className="space-y-2 text-xs">
              <li><Link href="/signup" className="hover:text-white transition text-brand-400 font-semibold">New Employee Sign Up</Link></li>
              <li><Link href="/login/employee" className="hover:text-white transition">Employee Login</Link></li>
              <li><Link href="/login/admin" className="hover:text-white transition">Admin Management Console</Link></li>
              <li><Link href="/chatbot" className="hover:text-white transition">AI Assistant</Link></li>
            </ul>
          </div>

          {/* Compliance & Security */}
          <div>
            <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wider mb-3">Compliance & Security</h4>
            <ul className="space-y-2 text-xs">
              <li className="flex items-center gap-1.5"><Shield className="w-3.5 h-3.5 text-brand-400" /> GDPR & Privacy Compliant</li>
              <li>Argon2id Encrypted Credentials</li>
              <li>Secure HttpOnly JWT Tokens</li>
              <li>NTP Server-Authoritative Clock</li>
            </ul>
          </div>
        </div>

        <div className="pt-8 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <p>© {new Date().getFullYear()} TRIVIK TECHNOLOGY. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <span className="hover:text-white cursor-pointer transition">Privacy Policy</span>
            <span className="hover:text-white cursor-pointer transition">Terms of Service</span>
            <span className="hover:text-white cursor-pointer transition">Audit Protocol</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
