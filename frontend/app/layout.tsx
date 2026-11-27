import type { Metadata } from "next";
import "./globals.css";
import CustomCursor from "@/components/common/CustomCursor";
import BackgroundAnimation from "@/components/common/BackgroundAnimation";

export const metadata: Metadata = {
  title: "TRIVIK TECHNOLOGY – AI-Powered Attendance Portal",
  description:
    "TRIVIK TECHNOLOGY official employee attendance monitoring platform with conversational AI check-in, real-time presence monitoring, and automated compliance.",
  icons: {
    icon: [
      { url: "/trivik-logo.png", type: "image/png" },
      { url: "/favicon.ico", type: "image/x-icon" },
    ],
    shortcut: "/trivik-logo.png",
    apple: "/trivik-logo.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased text-slate-900 bg-slate-50 min-h-screen selection:bg-brand-500 selection:text-white relative">
        {/* Global Interactive Animated Background */}
        <BackgroundAnimation />

        {/* Global Interactive Animated Cursor */}
        <CustomCursor />

        {/* Page Content */}
        {children}
      </body>
    </html>
  );
}
