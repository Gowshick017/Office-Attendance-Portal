import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { findUserByEmail, UserRecord } from "./db";

// Server Secret Key for JWT Signing
const JWT_SECRET = process.env.JWT_SECRET || "TRIVIK_ENTERPRISE_SECURE_JWT_SECRET_2026_AUTHORITATIVE";
export const JWT_EXPIRES_IN_SECONDS = 7 * 24 * 60 * 60; // 7 days session

export interface JWTPayload {
  sub: string; // User ID / Employee Code
  email: string;
  name: string;
  role: "EMPLOYEE" | "ADMIN" | "MANAGER";
  position: string;
  department: string;
  employeeId: string;
  iat?: number;
  exp?: number;
}

/**
 * Base64URL encode buffer or string
 */
function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

/**
 * Base64URL decode to string
 */
function base64UrlDecode(input: string): string {
  let base64 = input.replace(/-/g, "+").replace(/_/g, "/");
  while (base64.length % 4) {
    base64 += "=";
  }
  return Buffer.from(base64, "base64").toString("utf8");
}

/**
 * Secure password hashing using Node.js crypto scrypt (OWASP recommended)
 * Format: "salt:hash"
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derivedKey = crypto.scryptSync(password, salt, 64);
  return `${salt}:${derivedKey.toString("hex")}`;
}

/**
 * Timing-safe password verification preventing side-channel timing attacks
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  try {
    const parts = storedHash.split(":");
    if (parts.length !== 2) return false;
    const [salt, key] = parts;
    const keyBuffer = Buffer.from(key, "hex");
    const derivedKey = crypto.scryptSync(password, salt, 64);
    return crypto.timingSafeEqual(keyBuffer, derivedKey);
  } catch (err) {
    return false;
  }
}

/**
 * Generate standard RFC 7519 HMAC-SHA256 JWT Token
 */
export function signJWT(payload: JWTPayload, expiresInSec = JWT_EXPIRES_IN_SECONDS): string {
  const now = Math.floor(Date.now() / 1000);
  const header = {
    alg: "HS256",
    typ: "JWT",
  };

  const claims: JWTPayload = {
    ...payload,
    iat: now,
    exp: now + expiresInSec,
  };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(claims));
  const dataToSign = `${encodedHeader}.${encodedPayload}`;

  const signature = crypto
    .createHmac("sha256", JWT_SECRET)
    .update(dataToSign)
    .digest();

  const encodedSignature = base64UrlEncode(signature);
  return `${dataToSign}.${encodedSignature}`;
}

/**
 * Verify JWT Token integrity and expiration
 */
export function verifyJWT(token: string): JWTPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;

    const [encodedHeader, encodedPayload, encodedSignature] = parts;
    const dataToSign = `${encodedHeader}.${encodedPayload}`;

    const expectedSignature = crypto
      .createHmac("sha256", JWT_SECRET)
      .update(dataToSign)
      .digest();

    const expectedSignatureUrl = base64UrlEncode(expectedSignature);

    // Timing-safe comparison of signature
    const sigA = Buffer.from(encodedSignature);
    const sigB = Buffer.from(expectedSignatureUrl);

    if (sigA.length !== sigB.length || !crypto.timingSafeEqual(sigA, sigB)) {
      return null;
    }

    const payload: JWTPayload = JSON.parse(base64UrlDecode(encodedPayload));

    // Validate expiration
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp && payload.exp < now) {
      return null; // Expired
    }

    return payload;
  } catch (err) {
    return null;
  }
}

/**
 * Authorized Corporate Email Domains for TRIVIK TECHNOLOGY
 * Personal emails (gmail, yahoo, hotmail, etc.) are strictly prohibited.
 */
export const AUTHORIZED_COMPANY_DOMAINS = [
  "triviktech.com",
  "triviktechnology.com",
  "trivik.com",
  "trivik.internal",
];

export function isCompanyEmailDomain(email: string): boolean {
  if (!email || typeof email !== "string" || !email.includes("@")) return false;
  const domain = email.trim().toLowerCase().split("@")[1];
  return AUTHORIZED_COMPANY_DOMAINS.includes(domain);
}

/**
 * Generate 6-digit corporate verification OTP code
 */
export function generateVerificationCode(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

/**
 * Strict Input Validation and Sanitization
 */
export function validateEmail(email: string): boolean {
  if (!email || typeof email !== "string") return false;
  const re = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
  return re.test(email.trim()) && email.length <= 254;
}

export function validatePassword(password: string): { valid: boolean; reason?: string } {
  if (!password || typeof password !== "string") {
    return { valid: false, reason: "Password is required" };
  }
  if (password.length < 6) {
    return { valid: false, reason: "Password must be at least 6 characters long" };
  }
  if (password.length > 128) {
    return { valid: false, reason: "Password must not exceed 128 characters" };
  }
  return { valid: true };
}

export function sanitizeString(input: string): string {
  if (!input) return "";
  return input
    .replace(/[<>]/g, "") // remove potential HTML tag injection
    .trim();
}

/**
 * Extracts and verifies the authenticated user from Request (Bearer header or cookie)
 */
export function getAuthUser(req: NextRequest): UserRecord | null {
  const authHeader = req.headers.get("authorization");
  const cookieToken = req.cookies.get("trivik_session")?.value;

  let token = "";
  if (authHeader && authHeader.startsWith("Bearer ")) {
    token = authHeader.substring(7);
  } else if (cookieToken) {
    token = cookieToken;
  }

  if (!token) return null;

  const payload = verifyJWT(token);
  if (!payload || !payload.email) return null;

  // Retrieve user directly from database and ensure account is active
  const user = findUserByEmail(payload.email);
  if (!user || user.is_active === false) return null;

  return user;
}

/**
 * Route protection: requires any authenticated active user
 */
export function requireAuth(req: NextRequest): { user: UserRecord } | { errorResponse: NextResponse } {
  const user = getAuthUser(req);
  if (!user) {
    return {
      errorResponse: NextResponse.json(
        { error: "Unauthorized. Valid session token required." },
        { status: 401 }
      ),
    };
  }
  return { user };
}

/**
 * Route protection: requires ADMIN role
 */
export function requireAdmin(req: NextRequest): { user: UserRecord } | { errorResponse: NextResponse } {
  const authResult = requireAuth(req);
  if ("errorResponse" in authResult) {
    return authResult;
  }

  if (authResult.user.role !== "ADMIN") {
    return {
      errorResponse: NextResponse.json(
        { error: "Forbidden. Administrative privileges required." },
        { status: 403 }
      ),
    };
  }

  return { user: authResult.user };
}

/**
 * Attach secure authentication cookie to response
 */
export function setAuthCookie(res: NextResponse, token: string): void {
  res.cookies.set("trivik_session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: JWT_EXPIRES_IN_SECONDS,
    path: "/",
  });
}

/**
 * Clear authentication cookie across all browser variants
 */
export function clearAuthCookie(res: NextResponse): void {
  res.cookies.set("trivik_session", "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 0,
    expires: new Date(0),
    path: "/",
  });
  try {
    res.cookies.delete("trivik_session");
  } catch {}
}
