"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { safeAdminRedirect } from "@/lib/mfa";

/**
 * Door C of the console: Google Authenticator.
 *
 * Middleware sends a signed-in admin here until the session is `aal2`, so this
 * is the one console page reachable with a password or Google sign-in alone.
 * First visit: set the app up (QR code, or a typed key). Every sign-in after
 * that: type the 6-digit code. Supabase Auth does the TOTP work; this page only
 * drives `supabase.auth.mfa`.
 */

type Stage =
  | { kind: "loading" }
  | { kind: "setup"; factorId: string; qr: string; secret: string; uri: string }
  | { kind: "code"; factorId: string }
  | { kind: "failed"; message: string };

const APP_STORE = "https://apps.apple.com/app/google-authenticator/id388497605";
const PLAY_STORE = "https://play.google.com/store/apps/details?id=com.google.android.apps.authenticator2";

function explain(error: { code?: string } | null | undefined): string {
  switch (error?.code) {
    case "mfa_verification_failed":
    case "mfa_verification_rejected":
      return "That code didn't match. Codes change every 30 seconds, so type the one showing now. If it keeps failing, check that your phone sets its clock automatically.";
    case "mfa_challenge_expired":
      return "That took a little too long. Type the code showing now.";
    case "over_request_rate_limit":
      return "Too many tries. Wait a minute, then try again.";
    case "mfa_totp_enroll_not_enabled":
    case "mfa_totp_verify_not_enabled":
      return "Authenticator apps are switched off for this project. In Supabase, open Authentication → Multi-Factor, turn on the authenticator app (TOTP) option, then reload this page.";
    default:
      return "Something went wrong. Reload the page and try again.";
  }
}

export default function AdminVerifyPage() {
  const { signOut } = useAuth();
  const [stage, setStage] = useState<Stage>({ kind: "loading" });
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const started = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Once, even under StrictMode's double effect: each set-up run creates a
    // factor on the account.
    if (started.current) return;
    started.current = true;
    void (async () => {
      const supabase = createClient();
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error || !data) {
        setStage({ kind: "failed", message: explain(error) });
        return;
      }
      const factor = data.totp[0]; // verified factors only
      if (factor) {
        setStage({ kind: "code", factorId: factor.id });
        return;
      }
      // A set-up abandoned half-way (the page was reloaded before a code was
      // typed) leaves an unverified factor behind. It is useless without the QR
      // it came with, and it counts toward the account's limit — clear it.
      for (const f of data.all) {
        if (f.factor_type === "totp" && f.status !== "verified") {
          await supabase.auth.mfa.unenroll({ factorId: f.id });
        }
      }
      const { data: enrolled, error: enrollError } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "Google Authenticator",
        issuer: "Green Pack Delight",
      });
      if (enrollError || !enrolled) {
        setStage({ kind: "failed", message: explain(enrollError) });
        return;
      }
      setStage({
        kind: "setup",
        factorId: enrolled.id,
        qr: enrolled.totp.qr_code,
        secret: enrolled.totp.secret,
        uri: enrolled.totp.uri,
      });
    })();
  }, []);

  useEffect(() => {
    if (stage.kind === "setup" || stage.kind === "code") inputRef.current?.focus({ preventScroll: true });
  }, [stage.kind]);

  const verify = async (digits: string) => {
    if (stage.kind !== "setup" && stage.kind !== "code") return;
    if (digits.length !== 6) {
      setMessage("Type all 6 digits.");
      return;
    }
    setBusy(true);
    setMessage(null);
    const { error } = await createClient().auth.mfa.challengeAndVerify({
      factorId: stage.factorId,
      code: digits,
    });
    if (error) {
      setBusy(false);
      setCode("");
      setMessage(explain(error));
      inputRef.current?.focus();
      return;
    }
    // A full navigation, not router.push: middleware has to see the upgraded
    // session cookie the SDK has just written.
    window.location.replace(
      safeAdminRedirect(new URLSearchParams(window.location.search).get("redirect"))
    );
  };

  const leave = async () => {
    try {
      await signOut();
    } catch (err) {
      console.error("Sign-out failed:", err);
    }
    window.location.replace("/login?redirect=/admin");
  };

  const copyKey = async (secret: string) => {
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: the key is on screen to type.
    }
  };

  const codeForm = (
    <form
      className="mt-3 flex flex-col gap-3 sm:flex-row"
      onSubmit={(e) => {
        e.preventDefault();
        void verify(code);
      }}
    >
      <label htmlFor="totp-code" className="sr-only">
        6-digit code
      </label>
      <input
        ref={inputRef}
        id="totp-code"
        name="totp-code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={6}
        placeholder="123456"
        value={code}
        // Read-only, not disabled, while checking: a disabled input drops focus,
        // and after a wrong code the cursor should already be in the box.
        readOnly={busy}
        aria-busy={busy}
        onChange={(e) => {
          const next = e.target.value.replace(/\D/g, "").slice(0, 6);
          setCode(next);
          if (next.length === 6 && !busy) void verify(next);
        }}
        className="min-h-[48px] w-full rounded-lg border border-gray-300 bg-white px-4 text-center font-mono text-2xl tracking-[0.4em] text-gray-900 placeholder:text-gray-300 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-200 read-only:opacity-60 dark:border-gray-600 dark:bg-gray-900 dark:text-white dark:placeholder:text-gray-600 dark:focus:ring-green-900 sm:flex-1"
      />
      <button
        type="submit"
        disabled={busy}
        className="min-h-[48px] rounded-lg bg-green-600 px-6 text-sm font-semibold text-white transition-colors hover:bg-green-700 disabled:opacity-60"
      >
        {busy ? "Checking…" : "Verify"}
      </button>
    </form>
  );

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm dark:border-gray-700 dark:bg-gray-800 sm:p-8">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400">
          <svg className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4" />
          </svg>
        </div>

        {stage.kind === "loading" && (
          <>
            <h1 className="mt-4 text-2xl font-bold text-gray-900 dark:text-white">Two-step verification</h1>
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-400" role="status">
              Checking your account…
            </p>
          </>
        )}

        {stage.kind === "failed" && (
          <>
            <h1 className="mt-4 text-2xl font-bold text-gray-900 dark:text-white">Two-step verification</h1>
            <p role="alert" className="mt-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-900/20 dark:text-amber-300">
              {stage.message}
            </p>
          </>
        )}

        {stage.kind === "code" && (
          <>
            <h1 className="mt-4 text-2xl font-bold text-gray-900 dark:text-white">Enter your code</h1>
            <p className="mt-2 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
              Open <strong className="text-gray-900 dark:text-white">Google Authenticator</strong> on your phone and
              type the 6-digit code shown for <strong className="text-gray-900 dark:text-white">Green Pack Delight</strong>.
            </p>
            {codeForm}
          </>
        )}

        {stage.kind === "setup" && (
          <>
            <h1 className="mt-4 text-2xl font-bold text-gray-900 dark:text-white">Set up Google Authenticator</h1>
            <p className="mt-2 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
              The console now asks for a code from your phone after you sign in. Setting it up takes a minute, once.
            </p>

            <ol className="mt-6 space-y-6 text-sm text-gray-700 dark:text-gray-300">
              <li className="flex gap-3">
                <span className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-green-600 text-xs font-bold text-white">1</span>
                <p>
                  Install <strong className="text-gray-900 dark:text-white">Google Authenticator</strong> on your phone
                  {" "}(
                  <a href={APP_STORE} target="_blank" rel="noopener noreferrer" className="font-medium text-green-700 underline underline-offset-2 dark:text-green-400">iPhone</a>
                  {" · "}
                  <a href={PLAY_STORE} target="_blank" rel="noopener noreferrer" className="font-medium text-green-700 underline underline-offset-2 dark:text-green-400">Android</a>
                  ).
                </p>
              </li>

              <li className="flex gap-3">
                <span className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-green-600 text-xs font-bold text-white">2</span>
                <div className="min-w-0 flex-1">
                  <p>
                    In the app, tap <strong className="text-gray-900 dark:text-white">+</strong>, then{" "}
                    <strong className="text-gray-900 dark:text-white">Scan a QR code</strong>, and point the camera at this:
                  </p>
                  {/* White in both themes — a QR code needs the contrast to scan. */}
                  <div className="mt-3 inline-block rounded-xl border border-gray-200 bg-white p-3">
                    {/* eslint-disable-next-line @next/next/no-img-element -- an inline SVG data URI from Supabase */}
                    <img src={stage.qr} alt="QR code to add Green Pack Delight to Google Authenticator" width={176} height={176} />
                  </div>
                  <a
                    href={stage.uri}
                    className="mt-3 flex min-h-[44px] items-center justify-center rounded-lg border border-green-600 px-4 py-2 text-center text-sm font-semibold text-green-700 dark:text-green-400 sm:hidden"
                  >
                    On this phone? Add it to Google Authenticator
                  </a>
                  <p className="mt-3">
                    Can&apos;t scan it? Choose <strong className="text-gray-900 dark:text-white">Enter a setup key</strong> and type this key:
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <code className="break-all rounded-lg bg-gray-100 px-3 py-2 font-mono text-sm text-gray-900 dark:bg-gray-900 dark:text-white">
                      {stage.secret.replace(/(.{4})/g, "$1 ").trim()}
                    </code>
                    <button
                      type="button"
                      onClick={() => void copyKey(stage.secret)}
                      className="min-h-[36px] rounded-lg border border-gray-300 px-3 text-xs font-medium text-gray-700 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700"
                    >
                      {copied ? "Copied" : "Copy key"}
                    </button>
                  </div>
                </div>
              </li>

              <li className="flex gap-3">
                <span className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-green-600 text-xs font-bold text-white">3</span>
                <div className="min-w-0 flex-1">
                  <p>
                    Type the 6-digit code the app now shows for{" "}
                    <strong className="text-gray-900 dark:text-white">Green Pack Delight</strong>.
                  </p>
                  {codeForm}
                </div>
              </li>
            </ol>

            <p className="mt-6 rounded-lg bg-gray-50 px-4 py-3 text-xs leading-relaxed text-gray-600 dark:bg-gray-900/50 dark:text-gray-400">
              Keep the setup key somewhere private, like your password manager. If you change phones, it&apos;s how you
              get the codes back.
            </p>
          </>
        )}

        {message && (
          <p role="alert" className="mt-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-900/20 dark:text-amber-300">
            {message}
          </p>
        )}

        <div className="mt-8 space-y-2 border-t border-gray-200 pt-4 text-xs text-gray-500 dark:border-gray-700 dark:text-gray-400">
          {stage.kind === "code" && (
            <p>
              Lost your phone? The authenticator can be removed from this account in the Supabase dashboard; you&apos;ll
              set up a new one at your next sign-in.
            </p>
          )}
          <p>
            Wrong account?{" "}
            <button type="button" onClick={() => void leave()} className="font-medium text-green-700 underline underline-offset-2 dark:text-green-400">
              Sign out
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
