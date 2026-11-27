import fs from "fs";
import path from "path";

/**
 * Robust workspace path resolution that reliably determines the project root,
 * frontend, backend, and data directories regardless of whether Next.js is run
 * from the project root or the frontend directory.
 */

function resolveWorkspaceRoot(): string {
  const cwd = process.cwd();

  // If cwd is already the frontend directory
  if (
    fs.existsSync(path.join(cwd, "package.json")) &&
    (fs.existsSync(path.join(cwd, "next.config.mjs")) || fs.existsSync(path.join(cwd, "next.config.js")))
  ) {
    // If the parent directory contains "backend" or "scripts"
    const parentDir = path.resolve(cwd, "..");
    if (fs.existsSync(path.join(parentDir, "backend"))) {
      return parentDir;
    }
  }

  // If cwd is the workspace root
  if (
    fs.existsSync(path.join(cwd, "backend")) &&
    fs.existsSync(path.join(cwd, "frontend"))
  ) {
    return cwd;
  }

  // Fallback search up the directory tree
  let current = cwd;
  for (let i = 0; i < 4; i++) {
    if (
      fs.existsSync(path.join(current, "backend", "database")) ||
      (fs.existsSync(path.join(current, "frontend")) && fs.existsSync(path.join(current, "backend")))
    ) {
      return current;
    }
    const next = path.resolve(current, "..");
    if (next === current) break;
    current = next;
  }

  return cwd;
}

export const WORKSPACE_ROOT = resolveWorkspaceRoot();
export const FRONTEND_DIR = path.resolve(WORKSPACE_ROOT, "frontend");
export const BACKEND_DIR = path.resolve(WORKSPACE_ROOT, "backend");
export const DATA_DIR = path.resolve(FRONTEND_DIR, "data");
export const DATABASE_DIR = path.resolve(BACKEND_DIR, "database");

export const USERS_FILE = path.resolve(DATA_DIR, "users.json");
export const ATTENDANCE_FILE = path.resolve(DATA_DIR, "attendance.json");
export const CONFIG_FILE = path.resolve(BACKEND_DIR, "scripts", "config.json");

/**
 * Returns single authoritative database path (backend/database/attendflow.db)
 */
export function getDbPath(): string {
  return path.resolve(DATABASE_DIR, "attendflow.db");
}

/**
 * Returns all candidate locations for active_session.json (primary first)
 */
export function getActiveSessionPaths(): string[] {
  return [
    path.resolve(DATA_DIR, "active_session.json"),
    path.resolve(DATABASE_DIR, "active_session.json"),
  ];
}
