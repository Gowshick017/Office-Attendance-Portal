"use client";

import React, { useEffect, useRef } from "react";

/**
 * Ultra-High-Performance Hardware-Accelerated Interactive Cursor
 * - Zero React state updates on mousemove (eliminates 100% of re-renders and scroll lag)
 * - Uses direct DOM transform translate3d with GPU compositing
 * - Smooth lerp interpolation running on requestAnimationFrame
 * - Complete pointer-events: none isolation so clicks, inputs, and scrolling are instantaneous
 * - Automatically bypassed on mobile / touch devices
 */
export default function CustomCursor() {
  const dotRef = useRef<HTMLDivElement | null>(null);
  const ringRef = useRef<HTMLDivElement | null>(null);
  const glowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    // Only enable on desktop pointer devices
    if (typeof window === "undefined" || window.matchMedia("(pointer: coarse)").matches) {
      return;
    }

    let mouseX = -200;
    let mouseY = -200;
    let ringX = -200;
    let ringY = -200;
    let isHoveringInteractive = false;
    let animId: number;
    let isVisible = false;

    const onMouseMove = (e: MouseEvent) => {
      mouseX = e.clientX;
      mouseY = e.clientY;

      if (!isVisible) {
        isVisible = true;
        if (dotRef.current) dotRef.current.style.opacity = "1";
        if (ringRef.current) ringRef.current.style.opacity = "1";
        if (glowRef.current) glowRef.current.style.opacity = "0.7";
      }

      // Fast check for interactive elements (buttons, links, inputs)
      const target = e.target as HTMLElement | null;
      const isInteractive = !!target?.closest("button, a, input, select, textarea, [role='button'], .cursor-pointer");

      if (isInteractive !== isHoveringInteractive) {
        isHoveringInteractive = isInteractive;
        if (ringRef.current) {
          if (isInteractive) {
            ringRef.current.style.transform = `translate3d(${ringX - 22}px, ${ringY - 22}px, 0) scale(1.6)`;
            ringRef.current.style.borderColor = "rgba(34, 211, 238, 0.9)";
            ringRef.current.style.backgroundColor = "rgba(34, 211, 238, 0.08)";
          } else {
            ringRef.current.style.borderColor = "rgba(99, 102, 241, 0.6)";
            ringRef.current.style.backgroundColor = "transparent";
          }
        }
        if (dotRef.current) {
          dotRef.current.style.transform = `translate3d(${mouseX - 4}px, ${mouseY - 4}px, 0) scale(${isInteractive ? 0.6 : 1})`;
        }
      }
    };

    const onMouseDown = () => {
      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${ringX - 22}px, ${ringY - 22}px, 0) scale(0.85)`;
      }
    };

    const onMouseUp = () => {
      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${ringX - 22}px, ${ringY - 22}px, 0) scale(${isHoveringInteractive ? 1.6 : 1})`;
      }
    };

    const onMouseLeave = () => {
      isVisible = false;
      if (dotRef.current) dotRef.current.style.opacity = "0";
      if (ringRef.current) ringRef.current.style.opacity = "0";
      if (glowRef.current) glowRef.current.style.opacity = "0";
    };

    window.addEventListener("mousemove", onMouseMove, { passive: true });
    window.addEventListener("mousedown", onMouseDown, { passive: true });
    window.addEventListener("mouseup", onMouseUp, { passive: true });
    document.addEventListener("mouseleave", onMouseLeave, { passive: true });

    // Smooth 60-120 FPS lerp render loop
    const tick = () => {
      // Lerp ring towards mouse
      ringX += (mouseX - ringX) * 0.22;
      ringY += (mouseY - ringY) * 0.22;

      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${mouseX - 4}px, ${mouseY - 4}px, 0)`;
      }

      if (ringRef.current) {
        const scale = isHoveringInteractive ? 1.6 : 1;
        ringRef.current.style.transform = `translate3d(${ringX - 16}px, ${ringY - 16}px, 0) scale(${scale})`;
      }

      if (glowRef.current) {
        glowRef.current.style.transform = `translate3d(${ringX - 180}px, ${ringY - 180}px, 0)`;
      }

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mouseup", onMouseUp);
      document.removeEventListener("mouseleave", onMouseLeave);
      cancelAnimationFrame(animId);
    };
  }, []);

  return (
    <>
      {/* Interactive Cursor Spotlight Glow (GPU Composited) */}
      <div
        ref={glowRef}
        aria-hidden="true"
        className="fixed top-0 left-0 w-[360px] h-[360px] rounded-full pointer-events-none z-30 transition-opacity duration-300 opacity-0"
        style={{
          background: "radial-gradient(circle, rgba(56, 189, 248, 0.08) 0%, rgba(99, 102, 241, 0.03) 45%, transparent 70%)",
          willChange: "transform",
        }}
      />

      {/* Outer Spring Follower Ring */}
      <div
        ref={ringRef}
        aria-hidden="true"
        className="fixed top-0 left-0 w-8 h-8 rounded-full border border-indigo-400/60 pointer-events-none z-50 transition-[border-color,background-color] duration-150 opacity-0"
        style={{
          willChange: "transform",
        }}
      />

      {/* Precise Center Point Dot */}
      <div
        ref={dotRef}
        aria-hidden="true"
        className="fixed top-0 left-0 w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)] pointer-events-none z-50 opacity-0"
        style={{
          willChange: "transform",
        }}
      />
    </>
  );
}
