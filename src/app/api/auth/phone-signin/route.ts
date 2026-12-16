import { NextResponse } from "next/server";
import { isFoodstuffOnly, VENDOR_PORTAL_CLOSED_MESSAGE } from "@/lib/storefront-mode";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";

/**
 * Sign in with a phone number and password.
 *
 * This replaces `/api/verify/phone-lookup`, which answered any phone number
 * with the email address of the account behind it, with no limit, so anyone
 * could turn a list of numbers into a list of our users' emails. The browser
 * then signed in with that email itself. Now the server does both halves and
 * the email never leaves it:
 *
 *   1. find the account in the requested lane whose profile holds this phone
 *      number (stored as +234…, or as typed: 0…);
 *   2. sign in with its auth email and the typed password through the cookie
 *      client, so the session cookies go on this response.
 *
 * Every failure — unknown number, wrong password, an account in the other
 * lane — answers the same 401, so the route can't be used to test numbers.
 * Phone sign-in keeps its single step (no emailed code), as before.
 */

const GENERIC_ERROR = "That phone number and password don't match an account.";

/** The forms a Nigerian number may be stored in: +234…, 234…, 0…, as typed. */
function phoneForms(input: string): string[] {
  const digits = input.replace(/\D/g, "");
  const forms = new Set<string>();
  if (digits.startsWith("0") && digits.length === 11) {
    forms.add("+234" + digits.slice(1));
    forms.add("234" + digits.slice(1));
    forms.add(digits);
  } else if (digits.startsWith("234") && digits.length === 13) {
    forms.add("+" + digits);
    forms.add(digits);
    forms.add("0" + digits.slice(3));
  } else if (digits.length >= 7) {
    forms.add(digits);
    forms.add("+" + digits);
  }
  return Array.from(forms);
}

export async function POST(request: Request) {
  try {
    if (!(await rateLimit(`phone-signin:${clientIp(request)}`, 15, 3600))) {
      return tooManyRequests();
    }

    const body = (await request.json().catch(() => null)) as {
      phone?: unknown;
      password?: unknown;
      mode?: unknown;
    } | null;
    const phone = typeof body?.phone === "string" ? body.phone.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    if (!phone || !password || phone.length > 32 || password.length > 256) {
      return NextResponse.json(
        { success: false, error: "Phone number and password are required" },
        { status: 400 }
      );
    }

    const loginMode: "customer" | "vendor" = body?.mode === "vendor" ? "vendor" : "customer";
    if (loginMode === "vendor" && isFoodstuffOnly()) {
      return NextResponse.json({ success: false, error: VENDOR_PORTAL_CLOSED_MESSAGE }, { status: 403 });
    }

    const forms = phoneForms(phone);
    if (forms.length === 0) {
      return NextResponse.json({ success: false, error: GENERIC_ERROR }, { status: 401 });
    }
    // Per number as well as per address, so one number can't be tried from many.
    if (!(await rateLimit(`phone-signin:${forms[0]}`, 10, 3600))) {
      return tooManyRequests();
    }

    // The same roles each lane admits on the email path (email-otp/start):
    // customer lane = customer or courier; vendor lane = vendor; admin = both.
    const admin = createAdminClient();
    const { data: rows } = await admin
      .from("profiles")
      .select("id, role")
      .in("phone", forms)
      .limit(5);
    const laneRoles = loginMode === "vendor" ? ["vendor", "admin"] : ["customer", "courier", "admin"];
    const candidates = (rows ?? []).filter((row) => laneRoles.includes(row.role));
    // One number, two accounts in the same lane: we can't tell which was
    // meant, and guessing would sign someone into the wrong account.
    if (candidates.length !== 1) {
      return NextResponse.json({ success: false, error: GENERIC_ERROR }, { status: 401 });
    }

    const { data: userData } = await admin.auth.admin.getUserById(candidates[0].id);
    const authEmail = userData?.user?.email;
    if (!authEmail) {
      return NextResponse.json({ success: false, error: GENERIC_ERROR }, { status: 401 });
    }

    const supabase = await createClient();
    const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
      email: authEmail,
      password,
    });
    if (signInError || !signInData.user) {
      return NextResponse.json({ success: false, error: GENERIC_ERROR }, { status: 401 });
    }

    return NextResponse.json({ success: true, role: candidates[0].role });
  } catch (err) {
    console.error("POST /api/auth/phone-signin", err);
    return NextResponse.json({ success: false, error: "Could not sign in. Please try again." }, { status: 500 });
  }
}
