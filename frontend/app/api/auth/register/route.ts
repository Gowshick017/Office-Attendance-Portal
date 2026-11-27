import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import {
  createUser,
  createOrUpdateUser,
  enrollEmployeeFace,
  generateSeedEmbedding,
  findUserByEmail,
} from "@/lib/server/db";
import { CONFIG_FILE, getActiveSessionPaths } from "@/lib/server/paths";
import {
  signJWT,
  validateEmail,
  validatePassword,
  sanitizeString,
  isCompanyEmailDomain,
  setAuthCookie,
} from "@/lib/server/auth";
import {
  checkRateLimit,
  rateLimitExceededResponse,
  applySecurityHeaders,
  logAuditEvent,
} from "@/lib/server/security";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/register
 * Employee Registration Route:
 * Stores employee name, official company email, password, department, position,
 * and 128-D facial biometric vectors into the Relational SQLite Database (attendflow.db).
 */
export async function POST(req: NextRequest) {
  // Rate limiting: max 10 registrations per minute per IP
  const rateLimit = checkRateLimit(req, 10, 60 * 1000);
  if (!rateLimit.allowed) {
    return rateLimitExceededResponse(rateLimit.resetInSeconds);
  }

  try {
    const body = await req.json();
    const name = sanitizeString(body.name || "");
    const email = sanitizeString(body.email || "");
    const password = body.password || "";
    const position = sanitizeString(body.position || "Software Engineer");
    const department = sanitizeString(body.department || "Software Engineering");
    const employeeId = sanitizeString(body.employeeId || "");
    const embedding = body.embedding;
    const snapshot = body.snapshot || "";

    // 1. Validate Employee Name
    if (!name || name.trim().length < 2) {
      return applySecurityHeaders(
        NextResponse.json(
          { error: "Please enter the employee's full legal name (at least 2 characters)." },
          { status: 400 }
        )
      );
    }

    // 2. Validate Official Email
    if (!validateEmail(email)) {
      return applySecurityHeaders(
        NextResponse.json(
          { error: "Please enter a valid company email address." },
          { status: 400 }
        )
      );
    }

    // 3. Domain Check (Allow company domains only)
    if (!isCompanyEmailDomain(email)) {
      return applySecurityHeaders(
        NextResponse.json(
          {
            error:
              "Access Restricted: Please provide an official TRIVIK company email address (@triviktech.com).",
          },
          { status: 400 }
        )
      );
    }

    // 4. Validate Password
    const passCheck = validatePassword(password);
    if (!passCheck.valid) {
      return applySecurityHeaders(
        NextResponse.json(
          { error: passCheck.reason || "Password must be at least 6 characters long." },
          { status: 400 }
        )
      );
    }

    // 5. Require Face Data Collection
    if (!snapshot || typeof snapshot !== "string" || snapshot.trim().length < 50) {
      return applySecurityHeaders(
        NextResponse.json(
          { error: "Face registration is required. Please capture your face using the webcam or upload a clear face photo." },
          { status: 400 }
        )
      );
    }

    // 6. Authoritative Deep Learning Biometric Extraction (InsightFace ArcFace 512-D)
    // Accept client-provided 512-D vector, or extract from face snapshot via python engine
    let extractedEmbedding: number[] | null =
      Array.isArray(embedding) && (embedding.length === 512 || embedding.length === 128)
        ? embedding
        : null;
    let faceCropSnapshot: string = snapshot;

    if (!extractedEmbedding) {
      try {
        const engineScript = fs.existsSync(path.resolve(process.cwd(), "backend/scripts/face_engine.py"))
          ? path.resolve(process.cwd(), "backend/scripts/face_engine.py")
          : path.resolve(process.cwd(), "../backend/scripts/face_engine.py");

        const tempDir = path.resolve(process.cwd(), "data");
        if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });
        const tempImgPath = path.join(tempDir, `temp_reg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.jpg`);
        const base64Data = snapshot.includes(",") ? snapshot.split(",")[1] : snapshot;
        fs.writeFileSync(tempImgPath, Buffer.from(base64Data, "base64"));

        try {
          const out = execSync(`python "${engineScript}" extract --file "${tempImgPath}"`, {
            encoding: "utf8",
            timeout: 12000,
          });
          const parsed = JSON.parse(out);
          if (parsed.success && Array.isArray(parsed.embedding) && parsed.embedding.length === 512) {
            extractedEmbedding = parsed.embedding;
            if (parsed.faceCrop) {
              faceCropSnapshot = parsed.faceCrop;
            }
          } else {
            const errMsg = parsed.error || "No valid face detected in the captured image. Please look directly at the camera with good lighting.";
            return applySecurityHeaders(
              NextResponse.json(
                { error: `Biometric registration failed: ${errMsg}` },
                { status: 400 }
              )
            );
          }
        } finally {
          if (fs.existsSync(tempImgPath)) {
            try { fs.unlinkSync(tempImgPath); } catch {}
          }
        }
      } catch (err: any) {
        console.error("[Register] Error calling python face_engine.py:", err);
        return applySecurityHeaders(
          NextResponse.json(
            { error: "Biometric registration failed: No valid face detected in the captured image. Please look directly at the camera with good lighting." },
            { status: 400 }
          )
        );
      }
    }

    if (!extractedEmbedding || extractedEmbedding.length !== 512) {
      return applySecurityHeaders(
        NextResponse.json(
          { error: "Biometric registration failed: Could not extract reliable facial features. Please ensure your face is clearly visible." },
          { status: 400 }
        )
      );
    }

    // 7. Save or update user profile and enroll genuine 512-D biometrics in attendflow.db
    const existing = findUserByEmail(email);

    const user = createOrUpdateUser({
      name,
      email,
      password,
      position,
      department,
      employeeId: employeeId || undefined,
      role: "EMPLOYEE",
    });

    enrollEmployeeFace(user.email, extractedEmbedding, faceCropSnapshot || snapshot);

    // 8. Update startup configuration
    try {
      if (fs.existsSync(CONFIG_FILE)) {
        const cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8"));
        cfg.targetEmployeeEmail = user.email;
        cfg.autoDetectUser = true;
        fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), "utf8");
      }
    } catch {}

    // 9. Generate JWT Auth Token
    const token = signJWT({
      sub: user.employeeId,
      email: user.email,
      name: user.name,
      role: user.role,
      position: user.position,
      department: user.department,
      employeeId: user.employeeId,
    });

    const hasLiveFaceCapture = true;
    const safeEmployee = {
      id: user.id,
      name: user.name,
      email: user.email,
      employeeId: user.employeeId,
      position: user.position,
      department: user.department,
      role: user.role,
      avatar: snapshot || undefined,
      faceEnrolled: true,
      hasLiveFaceCapture,
    };

    // Synchronize active_session.json for this newly registered employee
    try {
      const sessionPayload = {
        user: safeEmployee,
        attendance: null,
        markedAt: Date.now(),
        source: "web_registration",
      };
      const sessionPaths = getActiveSessionPaths();
      for (const sp of sessionPaths) {
        try {
          fs.mkdirSync(path.dirname(sp), { recursive: true });
          fs.writeFileSync(sp, JSON.stringify(sessionPayload, null, 2), "utf8");
        } catch {}
      }
    } catch (e) {
      console.warn("Could not write active_session.json on register:", e);
    }

    logAuditEvent({
      userId: user.id,
      eventType: existing ? "USER_UPDATED" : "USER_REGISTERED",
      severity: "INFO",
      details: `Employee ${existing ? "updated" : "registered"} (${user.email}, ${user.employeeId}, Biometrics: ${hasLiveFaceCapture ? "Live Camera" : "Seed"})`,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
    });

    const response = NextResponse.json(
      {
        success: true,
        message: existing
          ? "Employee profile and biometric vectors updated successfully."
          : "Account created and registered in attendflow.db successfully.",
        employee: safeEmployee,
        token,
      },
      { status: existing ? 200 : 201 }
    );

    setAuthCookie(response, token);
    return applySecurityHeaders(response);
  } catch (err: any) {
    console.error("Registration error:", err);
    return applySecurityHeaders(
      NextResponse.json(
        { error: err?.message || "An unexpected error occurred during employee registration." },
        { status: 500 }
      )
    );
  }
}
