import { NextRequest, NextResponse } from "next/server";
import { enrollEmployeeFace, getAllUsers, createUser } from "@/lib/server/db";

export const dynamic = "force-dynamic";

/**
 * POST: Enroll or update an employee's facial biometrics
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { employeeId, name, email, department, position, embedding, snapshot } = body;

    if (!Array.isArray(embedding) || (embedding.length !== 128 && embedding.length !== 512)) {
      return NextResponse.json(
        { error: "Invalid face embedding vector. 128-D or 512-D numeric array required." },
        { status: 400 }
      );
    }

    let user = null;

    // 1. Try to update existing employee
    if (employeeId || email) {
      user = enrollEmployeeFace(employeeId || email, embedding, snapshot);
    }

    // 2. If new employee registration was submitted
    if (!user && name && email) {
      try {
        const newUser = createUser({
          name,
          email,
          password: "FaceAuth@AutoPassword123",
          department: department || "Engineering",
          position: position || "Team Member",
        });
        user = enrollEmployeeFace(newUser.employeeId, embedding, snapshot);
      } catch (e: any) {
        // If already exists, just update face
        user = enrollEmployeeFace(email, embedding, snapshot);
      }
    }

    if (!user) {
      return NextResponse.json(
        { error: "Could not find or create employee to enroll face." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `Face Biometrics Enrolled Successfully for ${user.name} (${user.employeeId})`,
      employee: {
        id: user.id,
        name: user.name,
        email: user.email,
        employeeId: user.employeeId,
        faceEnrolled: true,
      },
    });
  } catch (err: any) {
    console.error("Enrollment failed:", err);
    return NextResponse.json(
      { error: "Biometric enrollment failed", details: err?.message },
      { status: 500 }
    );
  }
}
