import { NextRequest, NextResponse } from "next/server";
import { getSqliteDb } from "./db";

// ---------------------------------------------------------------------------
// 1. IN-MEMORY RATE LIMITER (SLIDING WINDOW)
// ---------------------------------------------------------------------------
interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const rateLimitMap = new Map<string, RateLimitBucket>();

// Clean up stale entries every 5 minutes to prevent memory leaks
if (typeof setInterval !== "undefined") {
  setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of rateLimitMap.entries()) {
      if (bucket.resetAt < now) {
        rateLimitMap.delete(key);
      }
    }
  }, 5 * 60 * 1000);
}

/**
 * Checks and increments rate limiting for a client request
 * @param req NextRequest
 * @param maxRequests Maximum allowed requests in the window
 * @param windowMs Time window in milliseconds (default 60 seconds)
 * @returns { allowed: boolean, remaining: number, resetInSeconds: number }
 */
export function checkRateLimit(
  req: NextRequest,
  maxRequests = 60,
  windowMs = 60 * 1000
): { allowed: boolean; remaining: number; resetInSeconds: number } {
  // Extract client IP (handle proxies, Cloudflare, x-forwarded-for)
  const forwarded = req.headers.get("x-forwarded-for");
  const ip = forwarded ? forwarded.split(",")[0].trim() : "127.0.0.1";
  const pathname = req.nextUrl.pathname;
  const key = `${ip}:${pathname}`;

  const now = Date.now();
  const bucket = rateLimitMap.get(key);

  if (!bucket || bucket.resetAt < now) {
    rateLimitMap.set(key, { count: 1, resetAt: now + windowMs });
    return {
      allowed: true,
      remaining: maxRequests - 1,
      resetInSeconds: Math.ceil(windowMs / 1000),
    };
  }

  bucket.count += 1;
  const remaining = Math.max(0, maxRequests - bucket.count);
  const resetInSeconds = Math.ceil((bucket.resetAt - now) / 1000);

  if (bucket.count > maxRequests) {
    return {
      allowed: false,
      remaining: 0,
      resetInSeconds,
    };
  }

  return {
    allowed: true,
    remaining,
    resetInSeconds,
  };
}

/**
 * Creates a standard 429 Too Many Requests response
 */
export function rateLimitExceededResponse(resetInSeconds: number): NextResponse {
  return applySecurityHeaders(
    NextResponse.json(
      {
        error: "Too many requests. Rate limit exceeded.",
        message: `Please wait ${resetInSeconds} seconds before trying again.`,
        retryAfter: resetInSeconds,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(resetInSeconds),
        },
      }
    )
  );
}

// ---------------------------------------------------------------------------
// 2. HTTP SECURITY HEADERS (OWASP Standard)
// ---------------------------------------------------------------------------
export function applySecurityHeaders(res: NextResponse): NextResponse {
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("X-XSS-Protection", "1; mode=block");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("Permissions-Policy", "camera=(self), microphone=(), geolocation=()");
  res.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  return res;
}

// ---------------------------------------------------------------------------
// 3. INPUT VALIDATION & SANITIZATION
// ---------------------------------------------------------------------------
export function sanitizeText(input: unknown): string {
  if (typeof input !== "string") return "";
  return input
    .replace(/[<>]/g, "") // Strip HTML angle brackets to prevent script injection
    .trim();
}

export function validateEmail(email: unknown): boolean {
  if (typeof email !== "string") return false;
  const re = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
  return re.test(email.trim()) && email.length <= 254;
}

export function validateIsoDate(dateStr: unknown): boolean {
  if (typeof dateStr !== "string") return false;
  return /^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim());
}

export function validatePositiveNumber(val: unknown): boolean {
  return typeof val === "number" && !isNaN(val) && val > 0 && isFinite(val);
}

// ---------------------------------------------------------------------------
// 4. DATABASE-BACKED AUDIT LOGGING
// ---------------------------------------------------------------------------
export function logAuditEvent(params: {
  userId?: string | null;
  eventType: string;
  severity?: "INFO" | "WARN" | "ERROR" | "SECURITY";
  details: string;
  ipAddress?: string;
  userAgent?: string;
}): void {
  try {
    const db = getSqliteDb();
    if (!db) return;

    const logId = `aud_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`;
    const severity = params.severity || "INFO";
    const ip = params.ipAddress || "127.0.0.1";
    const ua = params.userAgent || "AttendFlow-API";

    db.prepare(`
      INSERT INTO audit_logs (id, user_id, event_type, severity, details, ip_address, user_agent, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))
    `).run(logId, params.userId || null, params.eventType, severity, params.details, ip, ua);
  } catch (err) {
    console.warn("[AuditLog] Failed to record audit event:", err);
  }
}
