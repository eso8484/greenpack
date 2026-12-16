import { NextResponse } from "next/server";
import { z } from "zod";
import { flutterwaveResolveAccount } from "@/lib/flutterwave";
import { createClient } from "@/lib/supabase/server";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";

const ResolveSchema = z.object({
  accountNumber: z.string().regex(/^\d{10}$/, "Account number must be 10 digits"),
  bankCode: z.string().min(1, "Bank code is required"),
});

/**
 * Turns a bank account number into the holder's name, for the payout forms
 * (/seller/payout and the courier dashboard). It was open to anyone, without a
 * limit — a free "whose account is this?" lookup on our Flutterwave key. Now
 * only a signed-in vendor, courier or admin may ask, 20 times an hour.
 */
export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Please sign in first." }, { status: 401 });
    }
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    if (!profile || !["vendor", "courier", "admin"].includes(profile.role)) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }
    if (!(await rateLimit(`banks-resolve:${user.id}`, 20, 3600))) {
      return tooManyRequests("Too many account checks. Please wait a while and try again.");
    }

    const body = await request.json();
    const parsed = ResolveSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const resolved = await flutterwaveResolveAccount(
      parsed.data.accountNumber,
      parsed.data.bankCode
    );

    return NextResponse.json({
      success: true,
      data: {
        account_name: resolved.account_name,
        account_number: resolved.account_number,
      },
    });
  } catch (err) {
    console.error("POST /api/banks/resolve", err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Failed to resolve account",
      },
      { status: 502 }
    );
  }
}
