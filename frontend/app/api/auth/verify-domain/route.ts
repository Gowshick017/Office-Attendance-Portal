import { NextRequest, NextResponse } from "next/server";
import {
  validateEmail,
  isCompanyEmailDomain,
  generateVerificationCode,
  AUTHORIZED_COMPANY_DOMAINS,
  sanitizeString,
} from "@/lib/server/auth";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawEmail = sanitizeString(body.email || "");

    if (!validateEmail(rawEmail)) {
      return NextResponse.json(
        { error: "Please enter a properly formatted email address." },
        { status: 400 }
      );
    }

    if (!isCompanyEmailDomain(rawEmail)) {
      const enteredDomain = rawEmail.split("@")[1] || "unknown";
      return NextResponse.json(
        {
          error: `Access Denied: "@${enteredDomain}" is not an authorized company domain. Only official company email addresses (@triviktech.com) are permitted.`,
          allowedDomains: AUTHORIZED_COMPANY_DOMAINS,
          isCompanyDomain: false,
        },
        { status: 403 }
      );
    }

    // Generate authoritative 6-digit verification code
    const code = generateVerificationCode();

    return NextResponse.json({
      success: true,
      isCompanyDomain: true,
      domain: rawEmail.split("@")[1],
      verificationCode: code,
      message: `Corporate verification code dispatched to ${rawEmail}.`,
    });
  } catch (err: any) {
    return NextResponse.json({ error: "Failed to verify company email domain." }, { status: 500 });
  }
}
