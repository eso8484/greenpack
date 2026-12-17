#!/usr/bin/env node
/**
 * Smoke test: a minute of read-only checks against a running site, to run after
 * every deploy.
 *
 *   npm run smoke                                    the live store
 *   npm run smoke -- http://localhost:3000           a local server
 *   node --env-file=.env.local scripts/smoke.mjs     also checks the database's
 *                                                    public API (needs the two
 *                                                    NEXT_PUBLIC_SUPABASE_* values)
 *
 * It never signs in, never writes, never sends a code or an email, and never
 * calls the AI model: every request either reads a public page or is refused
 * before any work is done. Optional extras, by environment variable:
 *
 *   SMOKE_ADMIN_URL   the admin console's origin. Defaults to the production
 *                     console when the site is greenpackdelight.com
 *   SMOKE_VOICE_URL   the self-hosted voice server's origin: checks /health
 *
 * Exit code 0 only when every check passes. Warnings don't fail the run.
 */
const BASE = (process.argv[2] || "https://www.greenpackdelight.com").replace(/\/$/, "");
const IS_PROD = /(^|\.)greenpackdelight\.com$/.test(new URL(BASE).hostname);
const ADMIN = (process.env.SMOKE_ADMIN_URL || (IS_PROD ? "https://admin.greenpackdelight.com" : "")).replace(/\/$/, "");
const VOICE = (process.env.SMOKE_VOICE_URL || "").replace(/\/$/, "");
const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
const TIMEOUT_MS = Number(process.env.SMOKE_TIMEOUT_MS || 20000);

const results = [];

async function req(url, { method = "GET", body, headers = {} } = {}) {
  const started = Date.now();
  const res = await fetch(url, {
    method,
    redirect: "manual",
    headers: { "user-agent": "greenpack-smoke/1", ...(body ? { "content-type": "application/json" } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const text = await res.text();
  return { status: res.status, headers: res.headers, text, ms: Date.now() - started };
}

/** One check: `fn` returns nothing (pass), a string (fail), or { warn } (warning). */
async function check(name, fn) {
  try {
    const out = await fn();
    if (out && typeof out === "object" && out.warn) results.push({ name, state: "warn", note: out.warn });
    else if (typeof out === "string") results.push({ name, state: "fail", note: out });
    else results.push({ name, state: "pass" });
  } catch (err) {
    results.push({ name, state: "fail", note: err?.name === "TimeoutError" ? "timed out" : String(err?.message || err) });
  }
}

const expectStatus = (want) => (r) => {
  const wanted = Array.isArray(want) ? want : [want];
  return wanted.includes(r.status) ? undefined : `answered ${r.status}, expected ${wanted.join(" or ")}`;
};
const status = (url, want, opts) => () => req(url, opts).then(expectStatus(want));
const redirectsTo = (url, target, codes = [307, 308]) => async () => {
  const r = await req(url);
  if (!codes.includes(r.status)) return `answered ${r.status}, expected a redirect`;
  const loc = r.headers.get("location") || "";
  return loc.includes(target) ? undefined : `redirects to ${loc}, expected ${target}`;
};

// --- Pages ---------------------------------------------------------------------
for (const path of ["/", "/packages", "/packages/family", "/packages/birthday", "/help", "/cart", "/login", "/register", "/terms", "/privacy", "/search?q=rice"]) {
  await check(`page ${path}`, async () => {
    const r = await req(BASE + path);
    if (r.status !== 200) return `answered ${r.status}`;
    if (!/Green Pack Delight/i.test(r.text)) return "page doesn't name the store";
    if (r.ms > 8000) return { warn: `slow: ${r.ms} ms` };
  });
}
await check("unknown package is a real 404", status(`${BASE}/packages/not-a-real-package`, 404));

// --- The hidden marketplace (Foodstuff-only mode) -----------------------------
for (const path of ["/browse", "/shop/anything", "/sell", "/foodstuff"]) {
  await check(`${path} goes to /packages`, redirectsTo(BASE + path, "/packages", [308]));
}
await check("/admin hands over to the console host", redirectsTo(`${BASE}/admin`, "/login?redirect="));

// --- Public APIs ---------------------------------------------------------------
await check("GET /api/packages lists the packages", async () => {
  const r = await req(`${BASE}/api/packages`);
  if (r.status !== 200) return `answered ${r.status}`;
  const slugs = (JSON.parse(r.text).data ?? []).map((p) => p.slug);
  for (const s of ["student", "family", "large-family"]) if (!slugs.includes(s)) return `missing the ${s} package`;
});
await check("GET /api/search/suggest finds rice", status(`${BASE}/api/search/suggest?q=rice`, 200));
await check("search box text can't add a filter", async () => {
  const r = await req(`${BASE}/api/search/suggest?q=${encodeURIComponent("a),name.ilike.*,(x")}`);
  return r.status === 200 ? undefined : `answered ${r.status}`;
});
await check("GET /api/search", status(`${BASE}/api/search?q=rice`, 200));
await check("GET /api/shops", status(`${BASE}/api/shops`, 200));

// --- Doors that must stay shut to a signed-out visitor --------------------------
await check("phone sign-in refuses an empty request", status(`${BASE}/api/auth/phone-signin`, 400, { method: "POST", body: {} }));
await check("the removed phone lookup stays removed", status(`${BASE}/api/verify/phone-lookup`, 404));
await check("bank-name lookup needs a staff session", status(`${BASE}/api/banks/resolve`, 401, { method: "POST", body: {} }));
await check("legacy market-run API is closed", status(`${BASE}/api/foodstuff/orders`, 403));
await check("upload needs a session", status(`${BASE}/api/upload`, 401, { method: "POST" }));
await check("profile needs a session", status(`${BASE}/api/profile`, 401));
await check("order list needs a session", status(`${BASE}/api/orders`, 401));
await check("support assistant needs a session", status(`${BASE}/api/support/assistant`, 401, { method: "POST", body: {} }));
await check("seller API is closed", status(`${BASE}/api/seller/shop`, 403));

// --- Headers ---------------------------------------------------------------------
await check("security headers", async () => {
  const r = await req(`${BASE}/packages`);
  const h = (k) => r.headers.get(k) || "";
  if (!h("content-security-policy")) return "no Content-Security-Policy";
  if (!/microphone=\(self\)/.test(h("permissions-policy"))) return "Permissions-Policy doesn't allow the microphone on our own pages";
  if (h("x-content-type-options") !== "nosniff") return "no X-Content-Type-Options: nosniff";
  if (BASE.startsWith("https:") && !h("strict-transport-security")) return "no Strict-Transport-Security";
});
if (IS_PROD) {
  await check("functions run next to the database (dub1)", async () => {
    const r = await req(`${BASE}/api/packages`);
    const id = r.headers.get("x-vercel-id") || "";
    return id.includes("dub1") ? undefined : { warn: `x-vercel-id is "${id}"` };
  });
}

// --- The admin console's door ------------------------------------------------------
if (ADMIN) {
  for (const path of ["/", "/login", "/admin"]) {
    await check(`console ${path} is a 404 without the door key`, status(ADMIN + path, 404));
  }
}

// --- The database's public API (migration 031) ---------------------------------------
if (SUPABASE_URL && ANON_KEY) {
  const rest = (path, opts = {}) =>
    req(`${SUPABASE_URL}/rest/v1/${path}`, { ...opts, headers: { apikey: ANON_KEY, authorization: `Bearer ${ANON_KEY}` } });
  const denied = (r) => (r.status === 401 || r.status === 403 ? undefined : `answered ${r.status}: anyone can read it`);
  await check("public shop columns are readable", async () => {
    const r = await rest("shops?select=name,slug&limit=1");
    return r.status === 200 ? undefined : `answered ${r.status}`;
  });
  await check("shop bank details are private", () => rest("shops?select=settlement_account_number&limit=1").then(denied));
  await check("shop payment subaccounts are private", () => rest("shops?select=flutterwave_subaccount_id&limit=1").then(denied));
  await check("shops select=* is refused", () => rest("shops?select=*&limit=1").then(denied));
  await check("rate limiter can't be called with the public key", () =>
    rest("rpc/check_rate_limit", { method: "POST", body: { p_key: "smoke", p_limit: 1, p_window_seconds: 1 } }).then(denied));
  // An update aimed at an id that can't exist: refused while migration 026 holds,
  // and it matches no row if it ever stops holding, so it can never change data.
  await check("orders can't be written with the public key", () =>
    rest("orders?id=eq.00000000-0000-0000-0000-000000000000", { method: "PATCH", body: { notes: "smoke" } }).then(denied));
} else {
  results.push({ name: "database checks", state: "skip", note: "set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (--env-file=.env.local)" });
}

// --- The self-hosted voice server ---------------------------------------------------------
if (VOICE) {
  await check("voice server /health", async () => {
    const r = await req(`${VOICE}/health`);
    if (r.status !== 200) return `answered ${r.status}`;
    if (r.ms > 3000) return { warn: `slow: ${r.ms} ms` };
  });
  await check("voice server refuses a call without the key", status(`${VOICE}/v1/transcriptions`, [401, 403], { method: "POST" }));
}

// --- Report -------------------------------------------------------------------------------
const mark = { pass: "ok  ", fail: "FAIL", warn: "warn", skip: "skip" };
console.log(`Smoke test: ${BASE}\n`);
for (const r of results) console.log(`${mark[r.state]}  ${r.name}${r.note ? ` — ${r.note}` : ""}`);
const count = (s) => results.filter((r) => r.state === s).length;
console.log(`\n${count("pass")} passed, ${count("fail")} failed, ${count("warn")} warnings, ${count("skip")} skipped`);
process.exit(count("fail") ? 1 : 0);
