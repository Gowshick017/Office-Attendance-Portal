import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, requireAdmin } from "@/lib/server/auth";
import {
  getAllUsers,
  createUser,
  updateUser,
  findUserByEmail,
  getAllDepartments,
  getAllPositions,
} from "@/lib/server/db";
import {
  applySecurityHeaders,
  sanitizeText,
  validateEmail,
  logAuditEvent,
} from "@/lib/server/security";
import { isCompanyEmailDomain } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

/**
 * GET /api/employees
 * Retrieves the staff directory.
 */
export async function GET(req: NextRequest) {
  try {
    const auth = getAuthUser(req);
    if (!auth) {
      return applySecurityHeaders(
        NextResponse.json({ error: "Unauthorized session. Please log in." }, { status: 401 })
      );
    }

    const url = new URL(req.url);
    const search = sanitizeText(url.searchParams.get("search") || "").toLowerCase();
    const deptFilter = sanitizeText(url.searchParams.get("department") || "ALL");
    const statusFilter = sanitizeText(url.searchParams.get("status") || "ALL").toUpperCase();

    let users = getAllUsers();

    if (search) {
      users = users.filter(
        (u) =>
          u.name.toLowerCase().includes(search) ||
          u.email.toLowerCase().includes(search) ||
          u.employeeId.toLowerCase().includes(search) ||
          u.department.toLowerCase().includes(search) ||
          u.position.toLowerCase().includes(search)
      );
    }

    if (deptFilter && deptFilter !== "ALL") {
      users = users.filter((u) => u.department.toLowerCase() === deptFilter.toLowerCase());
    }

    if (statusFilter && statusFilter !== "ALL") {
      if (statusFilter === "ACTIVE") {
        users = users.filter((u) => u.is_active === true || u.is_active == null);
      } else if (statusFilter === "SUSPENDED" || statusFilter === "INACTIVE") {
        users = users.filter((u) => u.is_active === false);
      }
    }

    const safeList = users.map((u) => ({
      id: u.id,
      employeeId: u.employeeId,
      name: u.name,
      email: u.email,
      department: u.department,
      position: u.position,
      role: u.role,
      status: u.is_active === false ? "SUSPENDED" : "ACTIVE",
      faceEnrolled: !!u.faceEnrolled,
      faceEnrolledAt: u.faceEnrolledAt,
      createdAt: u.createdAt,
    }));

    const departments = getAllDepartments();
    const positions = getAllPositions();

    return applySecurityHeaders(
      NextResponse.json({
        success: true,
        count: safeList.length,
        employees: safeList,
        departments,
        positions,
      })
    );
  } catch (err: any) {
    console.error("Employees GET error:", err);
    return applySecurityHeaders(
      NextResponse.json({ error: "Failed to fetch employee directory." }, { status: 500 })
    );
  }
}

/**
 * POST /api/employees
 * Admin provisions a new employee profile in SQLite with initial credentials and leave balances.
 */
export async function POST(req: NextRequest) {
  try {
    const adminAuth = requireAdmin(req);
    if ("errorResponse" in adminAuth) {
      return applySecurityHeaders(adminAuth.errorResponse);
    }

    const body = await req.json();
    const name = sanitizeText(body.name || "");
    const email = sanitizeText(body.email || "").toLowerCase();
    const department = sanitizeText(body.department || body.dept || "Software Engineering");
    const position = sanitizeText(body.position || "Software Engineer");
    const role = (sanitizeText(body.role || "EMPLOYEE").toUpperCase() as "EMPLOYEE" | "ADMIN") || "EMPLOYEE";
    const employeeId = sanitizeText(body.employeeId || body.id || "").toUpperCase();
    const password = body.password || "TrivikEmp@2026";

    // 1. Validation
    if (!name || name.length < 2) {
      return applySecurityHeaders(
        NextResponse.json({ error: "Employee name must be at least 2 characters long." }, { status: 400 })
      );
    }

    if (!validateEmail(email)) {
      return applySecurityHeaders(
        NextResponse.json({ error: "Please enter a valid work email address." }, { status: 400 })
      );
    }

    if (!isCompanyEmailDomain(email)) {
      return applySecurityHeaders(
        NextResponse.json(
          { error: "Employee email must end with an official authorized company domain (@triviktech.com)." },
          { status: 400 }
        )
      );
    }

    const existing = findUserByEmail(email);
    if (existing) {
      return applySecurityHeaders(
        NextResponse.json({ error: `An employee account already exists with email ${email}.` }, { status: 409 })
      );
    }

    // 2. Create user in SQLite
    const created = createUser({
      name,
      email,
      password,
      department,
      position,
      role,
      employeeId: employeeId || undefined,
    });

    logAuditEvent({
      userId: adminAuth.user.id,
      eventType: "EMPLOYEE_PROVISIONED",
      severity: "INFO",
      details: `Admin ${adminAuth.user.name} added employee ${created.name} (${created.employeeId}, ${created.email})`,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
    });

    return applySecurityHeaders(
      NextResponse.json(
        {
          success: true,
          message: `Employee ${created.name} (${created.employeeId}) registered successfully.`,
          employee: {
            id: created.id,
            employeeId: created.employeeId,
            name: created.name,
            email: created.email,
            department: created.department,
            position: created.position,
            role: created.role,
            status: "ACTIVE",
          },
        },
        { status: 201 }
      )
    );
  } catch (err: any) {
    console.error("Employees POST error:", err);
    return applySecurityHeaders(
      NextResponse.json({ error: err?.message || "Failed to create employee." }, { status: 400 })
    );
  }
}

/**
 * PATCH /api/employees
 * Admin modifies employee details or toggles status (ACTIVE vs SUSPENDED).
 */
export async function PATCH(req: NextRequest) {
  try {
    const adminAuth = requireAdmin(req);
    if ("errorResponse" in adminAuth) {
      return applySecurityHeaders(adminAuth.errorResponse);
    }

    const body = await req.json();
    const id = sanitizeText(body.id || body.employeeId || "");

    if (!id) {
      return applySecurityHeaders(
        NextResponse.json({ error: "Missing employee identifier (id)." }, { status: 400 })
      );
    }

    const updates: any = {};
    if (body.name) updates.name = sanitizeText(body.name);
    if (body.department || body.dept) updates.department = sanitizeText(body.department || body.dept);
    if (body.position) updates.position = sanitizeText(body.position);
    if (body.role) updates.role = sanitizeText(body.role).toUpperCase();
    if (body.status) {
      updates.isActive = sanitizeText(body.status).toUpperCase() === "ACTIVE";
    } else if (body.isActive !== undefined) {
      updates.isActive = Boolean(body.isActive);
    }
    if (body.password) {
      updates.password = body.password;
    }

    const updated = updateUser(id, updates);
    if (!updated) {
      return applySecurityHeaders(
        NextResponse.json({ error: `Employee ${id} not found.` }, { status: 404 })
      );
    }

    logAuditEvent({
      userId: adminAuth.user.id,
      eventType: "EMPLOYEE_UPDATED",
      severity: "INFO",
      details: `Admin ${adminAuth.user.name} modified employee ${updated.name} (${updated.employeeId})`,
      ipAddress: req.headers.get("x-forwarded-for") || "127.0.0.1",
    });

    return applySecurityHeaders(
      NextResponse.json({
        success: true,
        message: `Employee ${updated.name} updated successfully.`,
        employee: {
          id: updated.id,
          employeeId: updated.employeeId,
          name: updated.name,
          email: updated.email,
          department: updated.department,
          position: updated.position,
          role: updated.role,
          status: updated.is_active === false ? "SUSPENDED" : "ACTIVE",
        },
      })
    );
  } catch (err: any) {
    console.error("Employees PATCH error:", err);
    return applySecurityHeaders(
      NextResponse.json({ error: err?.message || "Failed to update employee." }, { status: 400 })
    );
  }
}
