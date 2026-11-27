"use client";

import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { Menu, X, UserCheck, Lock } from "lucide-react";

export default function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-slate-200/80 transition-all">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Official TRIVIK TECHNOLOGIES Logo */}
          <Link href="/" className="flex items-center gap-2 group">
            <Image
              src="/trivik-logo.png"
              alt="TRIVIK TECHNOLOGIES Logo"
              width={180}
              height={55}
              priority
              className="object-contain"
            />
          </Link>

          {/* Desktop Navigation Links */}
          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-600">
            <Link href="/home#features" className="hover:text-brand-600 transition-colors">
              Features
            </Link>
            <Link href="/home#how-it-works" className="hover:text-brand-600 transition-colors">
              How It Works
            </Link>
            <Link href="/signup" className="hover:text-brand-600 transition-colors font-semibold text-brand-600">
              New Employee Register
            </Link>
          </nav>

          {/* Desktop Action Buttons */}
          <div className="hidden md:flex items-center gap-3">
            <Link
              href="/signup"
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 hover:text-brand-600 hover:bg-slate-100 rounded-lg transition"
            >
              Sign Up
            </Link>
            <Link
              href="/login/employee"
              className="px-4 py-2 text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-lg shadow-sm hover:shadow transition-all flex items-center gap-1.5"
            >
              <UserCheck className="w-4 h-4" />
              Employee Login
            </Link>
            <Link
              href="/login/admin"
              className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg shadow-sm hover:shadow transition-all flex items-center gap-1.5"
            >
              <Lock className="w-3.5 h-3.5 text-slate-300" />
              Admin
            </Link>
          </div>

          {/* Mobile menu trigger */}
          <div className="md:hidden">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      {mobileMenuOpen && (
        <div className="md:hidden border-b border-slate-200 bg-white px-4 pt-2 pb-6 space-y-3">
          <Link
            href="/signup"
            onClick={() => setMobileMenuOpen(false)}
            className="block py-2 text-base font-bold text-brand-600"
          >
            Create Account / Sign Up
          </Link>
          <div className="pt-4 border-t border-slate-100 flex flex-col gap-2">
            <Link
              href="/login/employee"
              onClick={() => setMobileMenuOpen(false)}
              className="w-full text-center py-2.5 text-sm font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-lg"
            >
              Employee Login
            </Link>
            <Link
              href="/login/admin"
              onClick={() => setMobileMenuOpen(false)}
              className="w-full text-center py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
            >
              Admin Portal
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
