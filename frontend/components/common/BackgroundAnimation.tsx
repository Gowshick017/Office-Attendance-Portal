"use client";

import React, { useEffect, useRef } from "react";
import Image from "next/image";

/**
 * Modern High-Performance Animated Background Theme
 * - GPU-accelerated CSS transforms with will-change compositing
 * - Interactive mouse-reactive ambient shift without triggering React re-renders
 * - Zero CPU canvas loops for butter-smooth 60-120 FPS scrolling and interaction
 */
export default function BackgroundAnimation() {
  const meshRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    // Interactive subtle mouse parallax response
    let mouseX = 0;
    let mouseY = 0;
    let currentX = 0;
    let currentY = 0;
    let animId: number;

    const handleMouseMove = (e: MouseEvent) => {
      // Calculate normalized offset from screen center (-1 to 1)
      mouseX = (e.clientX / window.innerWidth - 0.5) * 30;
      mouseY = (e.clientY / window.innerHeight - 0.5) * 30;
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });

    const animate = () => {
      currentX += (mouseX - currentX) * 0.05;
      currentY += (mouseY - currentY) * 0.05;

      if (meshRef.current) {
        meshRef.current.style.transform = `translate3d(${currentX}px, ${currentY}px, 0)`;
      }

      animId = requestAnimationFrame(animate);
    };

    animId = requestAnimationFrame(animate);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      cancelAnimationFrame(animId);
    };
  }, []);

  return (
    <div className="fixed inset-0 pointer-events-none -z-20 overflow-hidden bg-slate-950">
      {/* Interactive Floating Gradient Mesh Container */}
      <div ref={meshRef} className="absolute inset-[-40px] pointer-events-none" style={{ willChange: "transform" }}>
        {/* Deep Ambient Aurora Orbs */}
        <div
          className="absolute -top-32 -left-32 w-[650px] h-[650px] rounded-full bg-gradient-to-tr from-indigo-600/15 via-blue-600/10 to-cyan-400/10 blur-[130px] animate-pulse"
          style={{ animationDuration: "8s" }}
        />
        <div
          className="absolute top-1/3 -right-40 w-[700px] h-[700px] rounded-full bg-gradient-to-bl from-purple-600/12 via-indigo-600/10 to-cyan-500/10 blur-[140px] animate-pulse"
          style={{ animationDuration: "11s" }}
        />
        <div
          className="absolute -bottom-40 left-1/4 w-[600px] h-[600px] rounded-full bg-gradient-to-t from-cyan-500/10 via-sky-600/8 to-transparent blur-[130px] animate-pulse"
          style={{ animationDuration: "9s" }}
        />
      </div>

      {/* FULL-SCREEN BACKGROUND LOGO: Grand, High-Visibility Responsive Watermark */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none z-0 p-4 sm:p-8">
        {/* Luminous Ambient Backlight Glow behind the Full-Screen Logo */}
        <div
          className="absolute w-[90vw] max-w-[1400px] h-[65vh] rounded-full bg-gradient-to-r from-indigo-600/20 via-cyan-500/15 to-purple-600/20 blur-[130px] opacity-80 animate-pulse pointer-events-none"
          style={{ animationDuration: "10s" }}
        />

        {/* Full-Screen Ambient Logo spanning across the entire page */}
        <div className="relative w-[95vw] max-w-[1400px] opacity-[0.22] sm:opacity-[0.25] filter drop-shadow-[0_0_60px_rgba(99,102,241,0.65)] drop-shadow-[0_0_120px_rgba(34,211,238,0.4)] brightness-125 contrast-110 pointer-events-none transition-transform duration-700">
          <Image
            src="/trivik-logo.png"
            alt="TRIVIK TECHNOLOGIES Background Logo"
            width={1400}
            height={525}
            priority
            className="w-full h-auto object-contain"
          />
        </div>
      </div>

      {/* Cybernetic High-Tech Micro Dot Grid */}
      <div
        className="absolute inset-0 opacity-[0.25]"
        style={{
          backgroundImage: `radial-gradient(circle at 1px 1px, rgba(99, 102, 241, 0.2) 1px, transparent 0)`,
          backgroundSize: "32px 32px",
        }}
      />

      {/* Subtle Top Linear Vignette */}
      <div className="absolute inset-0 bg-gradient-to-b from-slate-950/40 via-transparent to-slate-950/80 pointer-events-none" />
    </div>
  );
}
