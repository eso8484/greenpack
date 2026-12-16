import { NextResponse } from "next/server";
import { isFoodstuffOnly, VENDOR_PORTAL_CLOSED_MESSAGE } from "@/lib/storefront-mode";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveVendorAuthEmail } from "@/lib/vendor-identity";
import { rateLimit, clientIp, tooManyRequests } from "@/lib/rate-limit";

/**
 * Step 2 of OTP-gated email login.
 *
 * Flow:
 *   1. Verify the OTP for this email is valid and unused. The OTP was issued
 *      in /api/auth/email-otp/start *after* the password was already
 *      validated, so reaching this endpoint means both factors are in play.
 *   2. Sign in with the password to create the session and write session
 *      cookies — these go on the response so the client is now authenticated.
 *   3. Mark the OTP as used so it can't be replayed.
 */
export async function POST(request: Request) {
  try {
    const { email, password, code, mode } = (await request.json()) as {
      email?: string;
      password?: string;
      code?: string;
      mode?: "customer" | "vendor";
    };

    if (!email || !password || !code) {
      return NextResponse.json(
        { success: false, error: "Email, password, and code are required" },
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
    const normalizedCode = String(code).trim();

    // The code is matched in the query below, with no attempt count, so cap
    // guesses here: 10 per address and 30 per network every 10 minutes leaves
    // a 6-digit code out of reach, and a person retyping a code unaffected.
    const [byEmail, byIp] = await Promise.all([
      rateLimit(`email-otp-complete:${normalizedEmail}`, 10, 600),
      rateLimit(`email-otp-complete-ip:${clientIp(request)}`, 30, 600),
    ]);
    if (!byEmail || !byIp) {
      return tooManyRequests("Too many tries. Please wait a few minutes and try again.");
    }

    const admin = createAdminClient();

    // ─── Validate OTP ───────────────────────────────────────────────────────
    const { data: otp } = await admin
      .from("verification_otps")
      .select("*")
      .eq("identifier", normalizedEmail)
      .eq("type", "email_login")
      .eq("code", normalizedCode)
      .eq("used", false)
      .gte("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(1)
      .single();

    if (!otp) {
      return NextResponse.json(
        { success: false, error: "Invalid or expired code. Please try again." },
        { status: 400 }
      );
    }

    // ─── Complete sign-in (now writes session cookies) ─────────────────────
    // Resolve the lane to the right account first: a vendor account lives on its
    // own auth row under an internal address, so signing in with the typed email
    // here would authenticate the customer account sharing it. Mirrors the
    // resolution in /start.
    const authEmail =
      (loginMode === "vendor" ? await resolveVendorAuthEmail(normalizedEmail) : null) ??
      normalizedEmail;

    const supabase = await createClient();
    const { data: signInData, error: signInError } =
      await supabase.auth.signInWithPassword({
        email: authEmail,
        password,
      });

    if (signInError || !signInData.user) {
      // Should not happen because /start already validated, but cover the
      // edge case where the password was changed between start and complete.
      return NextResponse.json(
        { success: false, error: "Could not sign in. Please try again." },
        { status: 401 }
      );
    }

    // Mark OTP used (best-effort; even if this fails, the session is set and
    // the OTP expires in 10 minutes anyway).
    await admin
      .from("verification_otps")
      .update({ used: true })
      .eq("id", otp.id);

    // Look up the role so the client can pick the right post-login destination
    // without a follow-up profile fetch.
    const { data: profile } = await admin
      .from("profiles")
      .select("role")
      .eq("id", signInData.user.id)
      .single();

    const role = profile?.role ?? "customer";

    // Defense-in-depth — even though /start already gated on role, re-check
    // here in case the user's role was changed between OTP issue and
    // completion (e.g. a parallel admin promotion / demotion). Keep both gates
    // in step: a courier is admitted on the customer lane, because that is the
    // only lane they have and their account is their customer account.
    const isAdmin = role === "admin";
    const matchesMode =
      isAdmin ||
      (loginMode === "customer" && (role === "customer" || role === "courier")) ||
      (loginMode === "vendor" && role === "vendor");

    if (!matchesMode) {
      await supabase.auth.signOut({ scope: "local" });
      return NextResponse.json(
        {
          success: false,
          error:
            loginMode === "customer"
              ? "This account is no longer a customer account. Please contact support."
              : "This account is no longer a vendor account. Please contact support.",
          code: "ROLE_MISMATCH",
        },
        { status: 403 }
      );
    }

    return NextResponse.json({ success: true, role });
  } catch (err) {
    console.error("POST /api/auth/email-otp/complete", err);
    return NextResponse.json(
      { success: false, error: "Failed to complete OTP login" },
      { status: 500 }
    );
  }
}
