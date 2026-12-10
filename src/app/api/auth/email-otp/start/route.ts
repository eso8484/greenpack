import { NextResponse } from "next/server";
import { isFoodstuffOnly, VENDOR_PORTAL_CLOSED_MESSAGE } from "@/lib/storefront-mode";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateNumericOtp } from "@/lib/security";
import { resolveVendorAuthEmail } from "@/lib/vendor-identity";
import { rateLimit, clientIp, tooManyRequests } from "@/lib/rate-limit";
import {
  sendTransactionalEmail,
  transactionalEmailConfigured,
  emailContactHtml,
  emailContactText,
} from "@/lib/email";
import { EMAIL_LOGO_URL } from "@/lib/constants";

/**
 * Step 1 of OTP-gated email login.
 *
 * Flow:
 *   1. Validate that {email, password} actually authenticates. We do this by
 *      calling signInWithPassword (which transiently sets a session) and then
 *      immediately signing out so the client never receives a live session
 *      from this request — only the OTP completion step is allowed to set
 *      cookies.
 *   2. If credentials are valid, generate a 6-digit OTP, store it in
 *      verification_otps (TTL 10 min), and email it via the configured SMTP.
 *   3. Return success — the client then shows the OTP input.
 *
 * Why validate password first? Two reasons:
 *   - Prevents OTP spam for unknown emails (privacy + anti-abuse).
 *   - Ensures wrong-password attempts fail fast without burning email quota.
 *
 * Google OAuth is unaffected — it skips this endpoint entirely.
 */
export async function POST(request: Request) {
  try {
    if (!(await rateLimit(`email-otp-start:${clientIp(request)}`, 15, 3600))) {
      return tooManyRequests();
    }
    const { email, password, mode } = (await request.json()) as {
      email?: string;
      password?: string;
      mode?: "customer" | "vendor";
    };

    if (!email || typeof email !== "string" || !password || typeof password !== "string") {
      return NextResponse.json(
        { success: false, error: "Email and password are required" },
        { status: 400 }
      );
    }

    const loginMode: "customer" | "vendor" = mode === "vendor" ? "vendor" : "customer";
    // Foodstuff-only mode closes the vendor lane on the server, not just in
    // the page — a hand-built request must not be the way back in.
    if (loginMode === "vendor" && isFoodstuffOnly()) {
      return NextResponse.json({ success: false, error: VENDOR_PORTAL_CLOSED_MESSAGE }, { status: 403 });
    }
    const normalizedEmail = email.trim().toLowerCase();

    // ─── Step 0: which account is this lane asking for? ──────────────────────
    // A vendor account is its own auth row, filed under an internal address
    // rather than the one typed (see src/lib/vendor-identity.ts) — so the vendor
    // lane must authenticate against that address, or it would resolve to the
    // customer account sharing the same visible email. Everything user-facing
    // below (the OTP row, the email we send) stays on the typed address.
    //
    // No resolution means no vendor account for this email; the sign-in below
    // then falls through to the mismatch handling rather than failing obscurely.
    const authEmail =
      (loginMode === "vendor" ? await resolveVendorAuthEmail(normalizedEmail) : null) ??
      normalizedEmail;

    // ─── Step 1: validate credentials without leaving a live session ────────
    // We deliberately use the server client so any session it sets goes into
    // the response cookies — and we then sign out so those cookies are
    // cleared before returning. This means the client cannot bypass OTP by
    // intercepting cookies on this response.
    const supabase = await createClient();
    const { data: signInData, error: signInError } =
      await supabase.auth.signInWithPassword({
        email: authEmail,
        password,
      });

    if (signInError || !signInData.user) {
      // Wrong credentials, OR the customer lane aimed at an email that only has
      // a vendor account. The latter is not a wrong password — the person owns
      // that email — so say what actually happened instead of a blank refusal
      // that reads like a bug.
      if (loginMode === "customer" && (await resolveVendorAuthEmail(normalizedEmail))) {
        return NextResponse.json(
          {
            success: false,
            error:
              "This email has a vendor account but no customer account here. Sign in at the vendor centre, or create a customer account with a different email.",
            code: "CUSTOMER_ACCOUNT_MISSING",
          },
          { status: 403 }
        );
      }

      // Otherwise don't leak which of "user not found" vs "bad password" — both
      // return the same friendly message.
      return NextResponse.json(
        { success: false, error: "Invalid email or password" },
        { status: 401 }
      );
    }

    // ─── Step 1b: role-gate — separate customer and vendor login flows ─────
    // Customer login accepts customer **and courier**; vendor login accepts
    // vendor (and admin, who can act in either lane). A courier's account *is*
    // their customer account — `profiles.role` merely flips from `customer` to
    // `courier` on admin approval — and there is deliberately no `mode=courier`
    // lane, so the customer lane is the only door a courier has. Excluding them
    // locked approved couriers out of their own hub and told them they were
    // vendors. If the role doesn't match the selected mode we sign out and
    // return a directive error so the UI can route the user to the right place.
    // Admins pass either mode.
    const admin = createAdminClient();
    const { data: profile } = await admin
      .from("profiles")
      .select("role")
      .eq("id", signInData.user.id)
      .single();

    const role = profile?.role ?? "customer";
    const isAdmin = role === "admin";
    const matchesMode =
      isAdmin ||
      (loginMode === "customer" && (role === "customer" || role === "courier")) ||
      (loginMode === "vendor" && role === "vendor");

    if (!matchesMode) {
      await supabase.auth.signOut({ scope: "local" });
      if (loginMode === "customer") {
        return NextResponse.json(
          {
            success: false,
            error:
              "This email is a vendor account, not a customer one. You can create a customer account with the same email — the two are kept separate.",
            code: "ROLE_MISMATCH_VENDOR",
          },
          { status: 403 }
        );
      }
      return NextResponse.json(
        {
          success: false,
          error:
            "This email has a customer account, not a vendor one. Register your business to create a separate vendor account for it.",
          code: "ROLE_MISMATCH_CUSTOMER",
        },
        { status: 403 }
      );
    }

    // Tear down the transient session so the client cannot proceed without OTP.
    await supabase.auth.signOut({ scope: "local" });

    // ─── Step 2: generate + store OTP ──────────────────────────────────────
    // Rate limit: max 3 OTPs per email in the last 5 minutes.
    const { count } = await admin
      .from("verification_otps")
      .select("*", { count: "exact", head: true })
      .eq("identifier", normalizedEmail)
      .eq("type", "email_login")
      .gte("created_at", new Date(Date.now() - 5 * 60 * 1000).toISOString());

    if ((count ?? 0) >= 3) {
      return NextResponse.json(
        { success: false, error: "Too many attempts. Please wait 5 minutes." },
        { status: 429 }
      );
    }

    const code = generateNumericOtp(6);
    // Check the insert result. The previous version dropped the error which
    // meant a CHECK-constraint failure on `type` looked like success from the
    // client side — user received an email (no, wait — we hadn't sent it yet),
    // tried to verify, and saw "Invalid or expired code" because the row was
    // never persisted. Surface insert errors loudly so we never repeat that.
    const { error: insertError } = await admin
      .from("verification_otps")
      .insert({
        identifier: normalizedEmail,
        code,
        type: "email_login",
        expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      });
    if (insertError) {
      console.error("email-otp/start insert failed", insertError);
      return NextResponse.json(
        { success: false, error: "Could not start OTP login — please try again." },
        { status: 500 }
      );
    }

    // ─── Step 3: send via Resend (preferred) or SMTP fallback ─────────────
    if (!transactionalEmailConfigured()) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Email delivery is not configured. Ask the operator to set RESEND_API_KEY or SMTP_HOST/USER/PASS.",
        },
        { status: 503 }
      );
    }

    const ok = await sendTransactionalEmail({
      to: normalizedEmail,
      subject: "Your login code - Green Pack Delight",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 32px;">
          <div style="text-align: center; margin-bottom: 24px;">
            <img src="${EMAIL_LOGO_URL}" alt="Green Pack Delight" width="64" height="64" style="width: 64px; height: 64px; border-radius: 12px; display: inline-block;" />
            <h1 style="color: #22c55e; font-size: 22px; margin: 12px 0 0;">Green Pack Delight</h1>
          </div>
          <h2 style="color: #111; font-size: 20px; text-align: center;">Your login code</h2>
          <p style="color: #666; text-align: center;">Enter this code to finish signing in:</p>
          <div style="background: #f0fdf4; border: 2px solid #22c55e; border-radius: 12px; padding: 24px; text-align: center; margin: 24px 0;">
            <span style="font-size: 36px; font-weight: bold; letter-spacing: 8px; color: #111;">${code}</span>
          </div>
          <p style="color: #999; font-size: 13px; text-align: center;">This code expires in 10 minutes. If you didn't request it, ignore this email and change your password.</p>
${emailContactHtml()}
        </div>
      `,
      text: [
        `Your Green Pack Delight login code: ${code}`,
        "",
        "This code expires in 10 minutes.",
        "",
        ...emailContactText(),
      ].join("\n"),
    });

    if (!ok) {
      return NextResponse.json(
        { success: false, error: "Could not deliver the login code email." },
        { status: 502 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("POST /api/auth/email-otp/start", err);
    return NextResponse.json(
      { success: false, error: "Failed to start OTP login" },
      { status: 500 }
    );
  }
}
