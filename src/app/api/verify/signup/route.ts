import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyOtp } from "@/lib/otp";
import { rateLimit, clientIp, tooManyRequests } from "@/lib/rate-limit";
import { CUSTOMER_MIN_AGE, isAtLeastYearsOld } from "@/lib/age";

export async function POST(request: Request) {
  try {
    if (!(await rateLimit(`signup:${clientIp(request)}`, 10, 3600))) {
      return tooManyRequests();
    }

    const {
      email,
      password,
      fullName,
      phone,
      dateOfBirth,
      role,
      code,
      address,
      city,
      state,
      lat,
      lng,
    } = await request.json();

    if (!email || !password || !fullName || !code) {
      return NextResponse.json(
        { success: false, error: "Missing required fields" },
        { status: 400 }
      );
    }

    // The terms' minimum age, checked here too: the form's date limit is only
    // a hint to the browser. Before the code is used, so a mistyped date
    // doesn't cost the person their code.
    if (dateOfBirth && !isAtLeastYearsOld(String(dateOfBirth), CUSTOMER_MIN_AGE)) {
      return NextResponse.json(
        { success: false, error: `You must be at least ${CUSTOMER_MIN_AGE} years old to create an account.` },
        { status: 400 }
      );
    }

    const normalizedEmail = String(email).toLowerCase().trim();

    // SECURITY: verify the email OTP server-side HERE — this endpoint creates
    // the account, so it must not assume a separate /verify/check call ran.
    // Without this an attacker could POST directly and skip email verification.
    const otpResult = await verifyOtp({
      identifier: normalizedEmail,
      type: "email",
      code: String(code),
      consume: true,
    });
    if (!otpResult.ok) {
      return NextResponse.json(
        {
          success: false,
          error:
            otpResult.reason === "locked"
              ? "Too many incorrect attempts. Please request a new code."
              : "Invalid or expired verification code.",
        },
        { status: 401 }
      );
    }

    // SECURITY: never grant a privileged role from a client field. Self-service
    // signup may create customer or vendor (vendor is self-service by design and
    // still must create a shop to function). "courier" must go through
    // /courier/register + admin approval, and "admin" can never be self-assigned
    // — both are coerced to customer.
    const safeRole: "customer" | "vendor" = role === "vendor" ? "vendor" : "customer";

    // Vendor accounts are created by POST /api/vendor/register, which is what
    // the one remaining vendor signup form (/vendor/register) calls. That route
    // creates the account with its own auth row (see src/lib/vendor-identity.ts)
    // and — critically — signs it in. This endpoint creates accounts on the
    // address the user typed and lets the client sign in with it, which for a
    // vendor would authenticate their *customer* account instead. Refuse rather
    // than create a half-wired vendor. The /signup page redirects ?role=vendor
    // before it ever gets here; this is the backstop.
    if (safeRole === "vendor") {
      return NextResponse.json(
        {
          success: false,
          error: "Vendor accounts are registered at /vendor/register.",
          code: "VENDOR_SIGNUP_MOVED",
        },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();

    // Create user via admin API (email already confirmed since we verified it ourselves)
    const { data: authData, error: authError } =
      await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: fullName,
          role: safeRole,
        },
      });

    if (authError) {
      // Handle duplicate email
      if (
        authError.message.toLowerCase().includes("already") ||
        authError.message.toLowerCase().includes("exist")
      ) {
        return NextResponse.json(
          {
            success: false,
            error: "This email is already registered. Try logging in instead.",
          },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { success: false, error: authError.message },
        { status: 400 }
      );
    }

    if (!authData.user) {
      return NextResponse.json(
        { success: false, error: "Failed to create user" },
        { status: 500 }
      );
    }

    // Normalize phone for storage when provided.
    let normalizedPhone: string | null = null;
    if (typeof phone === "string" && phone.trim()) {
      const cleaned = phone.replace(/\D/g, "");
      if (cleaned.startsWith("0") && cleaned.length === 11) {
        normalizedPhone = "+234" + cleaned.slice(1);
      } else if (cleaned.startsWith("234")) {
        normalizedPhone = "+" + cleaned;
      } else {
        normalizedPhone = cleaned;
      }
    }

    // Update profile with additional fields. Location columns (address/lat/lng)
    // are nullable per migration 010 — if the migration hasn't been applied
    // yet they'll silently fail (logged below) without blocking signup.
    const profileUpdate: Record<string, unknown> = {
      // The address the user typed, alongside auth.users.email. Identical for a
      // customer; for a vendor the two diverge (see migration 017).
      email: normalizedEmail,
      full_name: fullName,
      phone: normalizedPhone,
      role: safeRole,
      date_of_birth: dateOfBirth || null,
      email_verified: true,
      phone_verified: false,
      terms_accepted: true,
      terms_accepted_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (typeof address === "string" && address.trim()) {
      profileUpdate.address = address.trim();
    }
    if (typeof city === "string" && city.trim()) {
      profileUpdate.city = city.trim();
    }
    if (typeof state === "string" && state.trim()) {
      profileUpdate.state = state.trim();
    }
    const numericLat = typeof lat === "number" ? lat : Number(lat);
    const numericLng = typeof lng === "number" ? lng : Number(lng);
    if (Number.isFinite(numericLat) && numericLat >= -90 && numericLat <= 90) {
      profileUpdate.lat = numericLat;
    }
    if (Number.isFinite(numericLng) && numericLng >= -180 && numericLng <= 180) {
      profileUpdate.lng = numericLng;
    }

    const { error: profileError } = await supabase
      .from("profiles")
      .update(profileUpdate)
      .eq("id", authData.user.id);

    if (profileError) {
      console.error("Profile update error:", profileError);
      // Retry without optional location columns in case migration 010 hasn't
      // been applied yet — signup must not fail just because we couldn't
      // persist coordinates.
      if (
        profileUpdate.address !== undefined ||
        profileUpdate.lat !== undefined ||
        profileUpdate.lng !== undefined
      ) {
        const fallback = { ...profileUpdate };
        delete fallback.address;
        delete fallback.city;
        delete fallback.state;
        delete fallback.lat;
        delete fallback.lng;
        await supabase
          .from("profiles")
          .update(fallback)
          .eq("id", authData.user.id);
      }
    }

    return NextResponse.json({
      success: true,
      userId: authData.user.id,
    });
  } catch (err) {
    console.error("POST /api/verify/signup", err);
    return NextResponse.json(
      { success: false, error: "Failed to create account" },
      { status: 500 }
    );
  }
}
