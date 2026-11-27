"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { ShieldCheck } from "lucide-react";

interface AuthCardProps {
  title: string;
  subtitle?: string;
  badgeText?: string;
  badgeType?: "employee" | "admin";
  children: React.ReactNode;
  footerContent?: React.ReactNode;
}

export default function AuthCard({
  title,
  subtitle,
  badgeText,
  badgeType = "employee",
  children,
  footerContent,
}: AuthCardProps) {
  return (
    <div className="w-full max-w-md mx-auto">
      {/* Main Clean Glassmorphic Card */}
      <div className="bg-white/95 backdrop-blur-xl rounded-3xl border border-slate-200/80 shadow-2xl shadow-indigo-950/5 p-6 sm:p-8 relative transition-all">
        {/* Title Part with Official TRIVIK TECHNOLOGIES Logo */}
        <div className="text-center mb-6">
          <Link href="/" className="inline-block group">
            <div className="p-2 transition-transform duration-200 group-hover:scale-105">
              <Image
                src="/trivik-logo.png"
                alt="TRIVIK TECHNOLOGIES Logo"
                width={250}
                height={78}
                priority
                className="object-contain mx-auto"
              />
            </div>
          </Link>

          {/* Subtitle / Portal Tag */}
          <div className="flex items-center justify-center gap-2 mt-1">
            <span className="text-[10px] font-extrabold tracking-widest uppercase text-indigo-700 bg-indigo-50 border border-indigo-200/70 px-2.5 py-0.5 rounded-full">
              Attendance Portal
            </span>
            {badgeText && (
              <span
                className={`text-[10px] font-bold tracking-wider uppercase px-2.5 py-0.5 rounded-full ${
                  badgeType === "admin"
                    ? "bg-slate-900 text-slate-100"
                    : "bg-brand-50 text-brand-700 border border-brand-200/80"
                }`}
              >
                {badgeText}
              </span>
            )}
          </div>

          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 mt-3">{title}</h1>
          {subtitle && (
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>

        {/* Form Body */}
        {children}

        {/* Subtle Security Badge */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>Zero-Biometric Secure Session</span>
        </div>
      </div>

      {/* Footer Navigation */}
      {footerContent && (
        <div className="mt-4 text-center text-xs sm:text-sm text-slate-600">
          {footerContent}
        </div>
      )}
    </div>
  );
}
