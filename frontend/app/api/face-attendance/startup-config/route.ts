import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { exec, spawn } from "child_process";

import { WORKSPACE_ROOT, BACKEND_DIR, CONFIG_FILE } from "@/lib/server/paths";

export const dynamic = "force-dynamic";

const ROOT_DIR = WORKSPACE_ROOT;
const SCRIPTS_DIR = path.join(BACKEND_DIR, "scripts");
const SETUP_PS1 = path.join(SCRIPTS_DIR, "setup_startup.ps1");

function getStartupFolder() {
  const appData = process.env.APPDATA || "";
  return path.join(appData, "Microsoft", "Windows", "Start Menu", "Programs", "Startup");
}

function isStartupInstalled(): boolean {
  try {
    const startupFolder = getStartupFolder();
    const shortcut = path.join(startupFolder, "AttendFlow_AutoAttendance.lnk");
    const batFallback = path.join(startupFolder, "AttendFlow_AutoAttendance.bat");
    return fs.existsSync(shortcut) || fs.existsSync(batFallback);
  } catch {
    return false;
  }
}

function readConfig() {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const data = fs.readFileSync(CONFIG_FILE, "utf-8");
      return JSON.parse(data);
    }
  } catch (e) {
    console.error("Error reading config.json:", e);
  }
  return {
    enabled: true,
    cameraConsent: true,
    apiUrl: "http://localhost:3000",
    mode: "silent",
    timeoutSeconds: 30,
    livenessFramesRequired: 6,
    confidenceThreshold: 65.0,
    livenessScoreThreshold: 0.8,
    targetEmployeeEmail: "gowshick@triviktech.com",
    fallbackEmployeeEmail: "gowshi@triviktech.com",
    autoOpenBrowser: true,
    soundChime: true,
    showToast: true,
  };
}

export async function GET() {
  try {
    const installed = isStartupInstalled();
    const config = readConfig();

    return NextResponse.json({
      success: true,
      installed,
      config,
      platform: process.platform,
      username: process.env.USERNAME || "User",
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to query startup config" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, config: updatedConfig } = body;

    // Save updated config if provided
    if (updatedConfig) {
      if (!fs.existsSync(SCRIPTS_DIR)) {
        fs.mkdirSync(SCRIPTS_DIR, { recursive: true });
      }
      const current = readConfig();
      const merged = { ...current, ...updatedConfig };
      fs.writeFileSync(CONFIG_FILE, JSON.stringify(merged, null, 2), "utf-8");
    }

    if (action === "install") {
      await new Promise<void>((resolve, reject) => {
        exec(
          `powershell -NoProfile -ExecutionPolicy Bypass -File "${SETUP_PS1}"`,
          { cwd: ROOT_DIR },
          (error) => {
            if (error) reject(error);
            else resolve();
          }
        );
      });
    } else if (action === "uninstall") {
      await new Promise<void>((resolve, reject) => {
        exec(
          `powershell -NoProfile -ExecutionPolicy Bypass -File "${SETUP_PS1}" -Uninstall`,
          { cwd: ROOT_DIR },
          (error) => {
            if (error) reject(error);
            else resolve();
          }
        );
      });
    } else if (action === "test") {
      // Launch python test runner detached in silent background mode
      const pythonScript = path.join(SCRIPTS_DIR, "laptop_startup_attendance.py");
      const current = readConfig();
      const testFlag = current?.mode === "hud" ? "--gui" : "--silent";
      spawn("python", [pythonScript, testFlag], {
        cwd: ROOT_DIR,
        detached: true,
        stdio: "ignore",
      }).unref();
    }

    const installed = isStartupInstalled();
    const currentConfig = readConfig();

    return NextResponse.json({
      success: true,
      actionApplied: action || "config_updated",
      installed,
      config: currentConfig,
      message:
        action === "install"
          ? "Laptop Startup Auto-Attendance has been enabled. The camera will activate silently upon login."
          : action === "uninstall"
          ? "Laptop Startup Auto-Attendance has been removed from Windows Startup."
          : action === "test"
          ? "Triggered background face recognition test. Attendance will be recorded and a desktop toast notification will appear."
          : "Configuration saved successfully.",
    });
  } catch (err: any) {
    console.error("Error updating startup configuration:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Operation failed" },
      { status: 500 }
    );
  }
}
