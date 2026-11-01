# GreenPack Delight — Platform Cost Analysis & Google Play Launch Plan
## Developer's Edition — technical reference

**Prepared:** 17 September 2026
**Scope:** every one-time and recurring cost required to (a) build and ship the GreenPack
Delight Android app on Google Play, and (b) run the existing web platform at its current
scale and at 10,000–20,000 users.
**Currency:** **every figure in this document is in Nigerian Naira (₦).** Vendors publish
their prices in other currencies (US dollars, euros, pounds, rupees); all of them have been
converted to naira at the rates below and rounded to sensible figures. The conversion is:

| | Rate used |
|---|---|
| **US$1** | **₦1,330.70** |
| €1 | ₦1,530.94 |
| £1 | ₦1,786.35 |
| ₹1 | ₦13.86 |

The naira rate is the one supplied for this document. The euro, pound and rupee rates are
derived from market rates of 17 September 2026 and are listed only because two vendors publish
in those currencies. **These subscriptions are billed in foreign currency, so the naira cost
moves with the exchange rate even when nothing about the business changes** — see section 9,
trap 11.

---

# 1. Executive summary

## The three numbers that matter

| | Amount | What it covers |
|---|---|---|
| **One-time, to launch** | **₦169,300** | Play Console account ₦33,300 + domain ₦16,000 + store artwork ₦120,000. The privacy policy, the CAC registration and the test device sit on the client's side of the table, not in this budget. |
| **Monthly, today (web only)** | **₦113,100** | Vercel, Supabase, domain, SMS, AI assistant, Firecrawl |
| **Monthly, after the app ships** | **₦199,600** | The above, plus error tracking, uptime monitoring and security scanning. Push notifications add nothing — Google's own service is free. |

## The one genuinely surprising finding

**GreenPack does not owe Google or Apple a commission on its payments.**

Both stores normally take 15–30% of any transaction that flows through an app. That rule
applies to *digital* goods — in-app currency, subscriptions, unlockable content. GreenPack
sells laundry, barbering, phone repair, fashion and food, and those are **physical goods and
real-world services**, which both stores exempt. Payments continue to go through Flutterwave
exactly as they do on the web today, at Flutterwave's 2%.

This is worth protecting. The moment GreenPack sells anything digital through the app — a
priority listing, a promoted-placement package, a vendor subscription — that revenue falls
inside the commission net and the store takes its cut. It is a design decision, not an
accident, and it should be a deliberate one.

## The cost that is easiest to underestimate

**Video.** The current platform accepts images only — the upload route takes JPEG, PNG, WebP
and GIF up to 5 MB into the `shop-assets` bucket, and video is stored as an external URL
field. Vendor video showcases are the platform's headline feature. The moment vendors upload
video directly, storage and egress become the largest line on the bill, and Supabase charges
**₦120 per GB** of egress against Cloudflare R2's **₦0**. On 1 TB of monthly video traffic
that is a **₦120,000/month difference for identical service**.

---

# 2. What the platform runs on today

Every service below is already live or already wired into the codebase. Costs are the
current monthly position.

### 2.1 The live stack

| Service | What it actually does | Current plan | Monthly |
|---|---|---|---|
| **Vercel** | Hosts the Next.js application. Both `greenpackdelight.com` and `vendor.greenpackdelight.com` are **one deployment serving two hostnames** — not two sites. | Hobby → Pro | ₦0 → **₦26,600** |
| **Supabase** | Three jobs in one: the PostgreSQL database (shops, orders, deliveries, profiles), authentication (logins, OTP, Google sign-in, sessions), and file storage (shop images in the `shop-assets` bucket). Row Level Security enforces who can read what. | Free → Pro | ₦0 → **₦33,300** |
| **Flutterwave** | Takes the customer's money and pays the vendor their share through subaccounts. Not a subscription — a percentage of each transaction. | 2% flat, uncapped | **variable** |
| **Termii** | Sends the SMS messages: new job alerts to couriers, "your courier is on the way" to customers, "courier has arrived" to vendors. | Pay per SMS | ≈ **₦13,300** |
| **OpenRouter** | The AI model behind the in-app support assistant that answers customer questions before escalating to a human agent. | Free tier (50 req/day) | **₦13,300** prepaid credit |
| **Firecrawl** | Reads and extracts content from web pages — used for research and data gathering. | Credit-based | **₦25,300** (Hobby) |
| **Domain** | `greenpackdelight.com`, renewed annually. | Annual | ≈ **₦1,300** |
| **GitHub** | Source code, version history, deployment hooks. | Free | **₦0** |

**Current total: ₦113,100/month**, assuming the paid tiers are active on Vercel and Supabase.

### 2.2 Two things about the current stack worth knowing

**Vercel's Hobby tier is not licensed for commercial use.** This is stated in Vercel's terms,
and it is easy to miss because nothing enforces it technically — the site works fine. If
GreenPack is taking payments, it is a commercial deployment and belongs on Pro at ₦26,600/month.
Treat this as a compliance cost, not an optional upgrade.

**Supabase's free tier pauses inactive projects.** A project with no traffic for a week is
suspended and the next visitor sees an error until someone manually restores it. At real
traffic this never triggers; during a quiet launch period it absolutely can. Pro at ₦33,300/month
removes the pause and adds daily backups — which matters a great deal once real orders and
real payout records are in the database.

### 2.3 The transaction economics

Choosing the wrong payment processor is the most expensive decision available here, because
it scales with revenue rather than with headcount.

| | **Flutterwave** | **Paystack** |
|---|---|---|
| Rate | 2% flat | 1.5% + ₦100 |
| Cap | **None** | **₦2,000** |
| Waives the fixed fee below | No | Yes — under ₦2,500 |

The two cross over at **₦20,000 per transaction**, where both charge ₦400.

- **Below ₦20,000** the two are within about **₦88** of each other. Below ₦2,500 Flutterwave
  is actually the *dearer* of the two, because Paystack waives its ₦100 fee there.
- **Above ₦20,000** Paystack pulls ahead and then stops growing entirely — its fee caps at
  ₦2,000 while Flutterwave's 2% keeps climbing. On a **₦500,000** order, Flutterwave charges
  ₦10,000 and Paystack charges ₦2,000. That is a **₦8,000 difference on every single
  transaction.**

On a marketplace moving appliances, bulk food orders, or high-value fashion, that gap is
material and worth raising before the contract is signed. The counter-argument is real:
switching means rebuilding the vendor payout flow, which is currently Flutterwave subaccounts
end to end. The honest position is that this is a **₦8,000-per-large-order** decision, and it
should be made deliberately rather than by default.

---

# 3. The cost to build the app with an AI agent

This is the question you asked most specifically, so it gets its own section with the
arithmetic shown.

## 3.1 What is actually being built

The existing Next.js application is wrapped for Android rather than rewritten. That is the
right call for a codebase of this size, and it is what the numbers below assume:

| | |
|---|---|
| Source files | 207 |
| Lines of code | 34,390 |
| Source size | 1.27 MB (≈ 317,000 tokens) |
| Database migrations | 17 |
| Distinct routes | 30+ |

A rewrite in Flutter or React Native would start at roughly **three to five times** this
cost, because it re-implements 34,000 lines that already work — including the split
vendor/customer identity model, the two-host session isolation, and seventeen migrations'
worth of schema.

## 3.2 The build, phase by phase

An agentic coding session bills per *turn* — one turn is one API request carrying the entire
conversation so far. The table estimates turns per phase:

| Phase | What happens | Est. turns |
|---|---|---:|
| 0 | Reconnaissance — read the repo, map routes, identify the API surface the app wraps | 25 |
| 1 | Capacitor core — init, `capacitor.config.ts`, decide remote-URL vs static export, generate the Android project | 60 |
| 2 | Native plugins — StatusBar, SplashScreen, Push, Camera, Filesystem, Share, Network, App, Browser, Keyboard, Haptics | 80 |
| 3 | **Auth and WebView** — Google OAuth inside a WebView, cookie/session handling on the native origin, deep-link redirect back into the app | 90 |
| 4 | Store assets and config — icons, splash, feature graphic, screenshots, privacy policy, Data Safety form, content rating | 50 |
| 5 | Build pipeline — Gradle signing, keystore, AAB, versioning | 60 |
| 6 | Device debugging — emulator and physical device, internal testing track, crash triage | 95 |
| | **Total** | **≈ 460** |

Phase 3 is flagged deliberately. The platform's session model is **host-only cookies** —
`greenpackdelight.com` and `vendor.greenpackdelight.com` deliberately hold *independent*
sessions. An Android WebView is a third origin with its own cookie jar, and Google's OAuth
policy blocks sign-in from an embedded WebView outright. Resolving that is the single
largest unknown in the build and the most likely source of cost overrun.

## 3.3 Token arithmetic

Per-turn token consumption in an agentic loop is dominated by *input*, because the whole
conversation is resent every turn.

| Assumption | Value |
|---|---|
| Average input per turn | 70,000 tokens |
| Average output per turn | 2,000 tokens |
| Total turns | 460 |

**Total input ≈ 32.2 million tokens. Total output ≈ 0.92 million tokens.**

### Cost, paying per token (API rates)

Current published Anthropic rates:

| Model | Input / MTok | Output / MTok |
|---|---|---|
| Claude Opus 5 | ₦6,700 | ₦33,300 |
| Claude Sonnet 5 | ₦2,700 | ₦13,300 |
| Claude Haiku 4.5 | ₦1,300 | ₦6,700 |

| Scenario | Input cost | Output cost | **Total** |
|---|---|---|---|
| Sonnet 5, no caching | ₦85,700 | ₦12,200 | **₦97,900** |
| Opus 5, no caching | ₦214,000 | ₦30,600 | **₦244,600** |
| Sonnet 5, 70% cached¹ | ₦31,700 | ₦12,200 | **≈ ₦43,900** |
| Opus 5, 70% cached¹ | ₦79,300 | ₦30,600 | **≈ ₦109,900** |

¹ Cached input is billed at roughly **0.1×** the normal input rate. Assuming 70% of input is
served from cache, the effective input rate becomes `0.3 + (0.7 × 0.1) = 0.37×` the list
price. Cache *writes* carry a small premium (~1.25×), which adds roughly 8% — folded into
the figures above.

### Cross-check against Anthropic's own benchmark

Anthropic publishes Claude Code usage guidance of **≈ ₦17,300 per active developer-day** and
**₦200,000–333,000 per developer per month**. Spread over a 15–20 working-day build, that implies
**₦259,000–432,000** — which sits inside, and slightly above, the bottom-up range above. The
bottom-up estimate is optimistic because it assumes no wasted turns; real builds include
dead ends, reverted changes, and sessions that run long enough to trigger context
compaction.

### The honest range

> **Budget ₦333,000–532,000 for a per-token build.**
> Best case with disciplined caching and no rework: **~₦66,500–120,000**.
> Realistic: **₦333,000–466,000**.
> Bad case — Opus 5 throughout, long uncompacted sessions, significant rework: **₦798,000+**.

## 3.4 The subscription alternative — and why it usually wins

Claude Code does not have to be billed per token. As of September 2026:

| Plan | Price | Claude Code included |
|---|---|---|
| Pro | ₦26,600/mo (₦22,600/mo billed annually, ₦266,000 up front) | Yes — light-to-medium daily use |
| Max 5x | ₦133,000/mo | Yes — ≈ 5× Pro capacity per 5-hour window |
| Max 20x | ₦266,000/mo | Yes — ≈ 20× Pro capacity, priority at peak |
| Team Premium | ₦133,000/seat/mo annually (₦166,000 monthly) | Yes, with admin controls |
| API | Pay per token | Yes, metered |

**A two-month build on Max 5x costs ₦266,000 flat.** That is below the realistic API estimate,
and — this is the part that matters — **it cannot overrun**. A runaway agentic loop costs you
nothing extra on a subscription; on the API it costs real money per wasted turn.

**Recommendation for the build phase:** move to **Max 5x for the one to two months the build
takes**, then decide afterwards whether to stay on it for maintenance or drop back to API
billing. Your current setup authenticates against the API directly, which means every turn of
this conversation is metered — worth changing before a 460-turn build begins.

## 3.5 Ongoing AI costs after launch

Building the app is not the end of AI spend. Three separate ongoing lines:

| Item | What it is | Monthly |
|---|---|---|
| Support assistant (OpenRouter) | The in-app AI that triages customer questions before handing to a human agent | ₦30,000 |
| Claude Code for maintenance | Bug fixes, feature work, dependency updates after launch | ₦0 (on Max) – ₦79,800 (API) |
| Firecrawl | Web scraping and data extraction for vendor/listing research | ₦25,300 |

**The OpenRouter line is the one to fix now.** The current free tier allows **50 requests per
day**. At 10,000 users the support assistant will hit that ceiling and fail — quietly, with no
error surfaced to you, because the failure looks like the assistant simply not replying.
A one-time **₦13,300 credit** raises the limit to **1,000 requests/day**, which is comfortably
above what 10,000 users generate. This is a ₦13,300 fix for a problem that will otherwise present
as a mysterious product failure at exactly the wrong moment.

# 4. Vendor verification (KYC)

Before paying a vendor real money, the platform should confirm two separate things: that the
**business** exists and is registered, and that the **person** claiming it is who they say
they are. This is what "KYC" (Know Your Customer) means in practice.

## 4.1 The headline: only one Nigerian provider publishes its prices

**Ninja (`ninja.ng`) is the only major Nigerian verification provider with a complete public
rate card.** Every other established provider — Prembly, Dojah, Youverify, Smile ID,
VerifyMe/QoreID — hides pricing behind a "contact sales" form or quotation builder. That
single fact should shape how this gets bought: with Ninja you can budget today, with the
others you cannot budget until you have been on a call.

## 4.2 Ninja's published rate card

| Check | Price | What it confirms |
|---|---|---|
| BVN lookup | **₦100** | Name, date of birth, phone |
| NIN lookup | **₦100** | Direct NIMC match — name, DOB, gender, phone, **photograph** |
| Driver's Licence lookup | **₦150** | *Currently paused — waitlist only* |
| CAC Business Lookup | **₦550** | Registration number → name, status, address, **full director list** |
| CAC Advanced Business Lookup | **₦1,200** | Adds company secretary and shareholder register with share types |
| Hosted KYC | **₦300** | Registry check **plus selfie match and liveness detection** |
| Hosted KYB | **₦1,000** | Business uploads CAC certificate; directors extracted automatically; ID + OTP per director |
| AML Screening | **₦500** | Sanctions, PEP and watchlist screening, local and international |

**Commercial terms — unusually favourable, and verified on the pricing page:**

- **No minimum commitment, no subscription, no platform fee.** Pre-fund a wallet and pay per
  verification.
- **One free lookup on signup**, runnable from the dashboard with no code — enough to
  validate response quality before spending anything.
- **Billed in Naira**, wallet topped up via Paystack.
- **Failed checks:** a "no match" is a real registry answer and *is* billed. If the registry
  is unreachable or times out, the charge is **automatically reversed**. Malformed input is
  rejected before deduction. Most providers are considerably less clear about this.
- Volume discounts begin at 50,000 verifications/month.
- Self-serve signup — no sales gate.

## 4.3 What a full vendor verification actually costs

A sensible vendor check combines three things: the business, the person, and a live face.

| Component | Check | Cost |
|---|---|---|
| The business | CAC Business Lookup | ₦550 |
| The person | NIN lookup | ₦100 |
| The person | BVN lookup | ₦100 |
| Proof of life | Hosted KYC (selfie + liveness) | ₦300 |
| | **Total per vendor** | **₦1,050** |

Ninja's published ceiling is **₦1,050 per vendor** — the benchmark every other provider's quote should be measured against.

| Vendor count | One-time cost |
|---|---|
| 100 vendors | ₦105,000 |
| 500 vendors | ₦525,000 |
| 1,000 vendors | ₦1,050,000 |
| 5,000 vendors | ₦5,250,000 (volume discount may apply) |

This is the cheapest of the three "trust" costs in this document — verification, security
testing, and monitoring — and it is the one that most directly protects revenue.

## 4.4 What the other providers cost (and why you cannot rely on it)

| Provider | What the pricing page actually shows |
|---|---|
| **Prembly / IdentityPass** | A quote builder defaulting to *"Estimated Price Range ₦0 - ₦0/request."* Page metadata claims *"from ₦670 per check"* — a marketing floor, **not** a rate. |
| **Dojah** | Two unnamed tiers: *"as low as ₦80 per API call"* and *"as low as ₦53 per API call."* No per-check breakdown. |
| **Youverify** | Four plans defined only by AI-token quotas (4M / 11M / 20M tokens) and entity counts. **No prices shown at all.** |
| **Smile ID** | The pricing URL **redirects to a sales booking form.** Nothing published. |
| **VerifyMe / QoreID** | FAQ's "Pricing and Payments" category links to a contact form. Only concrete offer: **30 days of free address verification** on signup. |
| **LumiID** | Publishes the table but **redacts every number** — all six rows read "₦XX per call." Unlimited free sandbox, which is genuinely useful for integration testing. |

**Practical read:** get quotes from Prembly and Dojah as a competitive check, but be aware
that quotes will vary with how large you sound on the call, and you cannot compare them to
Ninja's published numbers on equal footing. Ninja's ₦1,050 all-in is the benchmark to beat.

## 4.5 Paystack and Flutterwave are not KYC vendors

Worth stating because it is a natural assumption to make. Paystack's identity-verification
product covers only **account-number resolution** — free in Nigeria and Ghana, ZAR 3 in South
Africa. It is not NIN/BVN/CAC verification. Flutterwave publishes verification API
documentation but no identity-verification rate card. **Neither is usable for vendor
verification.**

## 4.6 CAC registration — the business-side cost

Revised CAC fees took effect **1 August 2025** (Official Gazette No. 92, Vol. 112). The
figures most relevant here:

| Service | Fee |
|---|---|
| Name Reservation | ₦5,000 |
| Incorporation with Share Capital | ₦10,000 per ₦1M of capital (small/private) |
| Business Name registration | **₦20,000** — see caveat |
| Status Report | ₦5,000 |
| Certified True Copy (per document) | ₦5,000 |
| Annual Returns — Small Company | ₦5,000 |
| Annual Returns — LTD/GTE | ₦10,000 |
| Letter of Good Standing | ₦10,000 |

> **Caveat, flagged honestly:** CAC's own website could not be reached to confirm the
> business-name fee. Secondary sources citing the 2025 gazette say **₦20,000**; a 2026-dated
> article says **₦11,000**. The ₦11,000 may be stale (pre-August-2025) or may reflect only
> part of the fee. **Confirm directly with CAC before budgeting.** The other figures in the
> table come from a gazette summary and are consistent across sources.

If the Play Console account is opened in the **company's** name, CAC registration is required
(and brings the D-U-N-S exemption from the 12-tester rule — see section 7).

## 4.7 Recommended approach

1. **Sign up with Ninja** and use the free lookup to validate response quality. Costs nothing.
2. **Run a paid pilot on ~50 vendors** — roughly **₦50,000**. This validates the flow
   end-to-end, including how often checks fail and what that does to the wallet balance.
3. **Only then commit.** If quality is acceptable, this is a ₦1,050-per-vendor line and needs
   no further procurement.
4. **In parallel, request quotes from Prembly and Dojah** as a competitive check on volume
   pricing. Do not delay the pilot waiting for them.

## 4.8 What could not be verified

- **CAC's own fee page** was unreachable; figures come from a gazette summary republished by
  a third party and from secondary sources.
- **The business-name registration fee** — sources conflict (₦11,000 vs ₦20,000).
- **Seamfix / VerifyNow** — no pricing, product or onboarding data found at all.
- **Mono and Okra** — not researched. Both are bank-data/direct-debit products rather than
  KYC, so their relevance here is likely low, but unconfirmed.
- **NIMC's official fee page** does not render without JavaScript. NIN issuance appears to be
  **free** for adults and minors; modifications cost **₦500 per field**, except Change of Date
  of Birth at **₦15,000** (one source says ₦16,000). There is no published price for a
  business to verify a NIN directly with NIMC — verification is sold through licensed
  aggregators, so the ₦100 aggregator rate *is* the market price.
- **Smile ID, Flutterwave and Youverify per-check prices** — none published.

# 5. Security testing and monitoring

This is the section that answers "how do we know it is safe before real money and real customer
data are on it?" It is split into four jobs, because they are genuinely different jobs and are
priced by different companies:

| Job | What it asks | Cheapest credible answer |
|---|---|---|
| **SAST** — static analysis | Does the *code* contain known-bad patterns? | Semgrep Free, SonarQube Cloud free |
| **SCA** — dependency scanning | Do the *libraries* we import have known holes? | GitHub Dependabot, Socket.dev Free |
| **DAST** — dynamic analysis | Can the *running site* be attacked from outside? | OWASP ZAP |
| **Human pentest** | Can a *person* get in? | Cobalt, or a fixed-scope freelancer |

Two more jobs belong here even though they are not "testing": **error tracking** (does the app
break in production, and do we find out?) and **uptime monitoring** (is it up?). Those are what
tell you something is wrong at 3am; the four above are what stop it happening.

## 5.1 The genuinely good news: a real ₦0/month baseline exists

This is unusual for security tooling, and it is worth stating plainly because most cost
documents at this point start asking for money. Every row below was confirmed free on the
vendor's own pricing page:

| Job | Tool | Free allowance |
|---|---|---|
| Dependency + secret scanning | **GitHub Dependabot** (GitHub Free) | Unlimited repos, auto-opens patch PRs |
| Static analysis (SAST) | **Semgrep Free Edition** | ≤10 contributors, ≤10 private repos |
| Second SAST opinion + code quality | **SonarQube Cloud** | Free forever on private projects ≤50,000 LOC |
| Supply-chain / malicious packages | **Socket.dev Free** | Unlimited devs and repos, 1,000 scans/mo |
| All-in-one belt and braces | **Aikido Developer** | 2 users, 10 repos, 250k protected requests/mo |
| Dynamic scanning (DAST) | **OWASP ZAP** | Free and open source — **no paid tier exists** |
| Load testing | **k6 / Grafana Cloud** | 500 virtual-user-hours per month |
| Uptime | **UptimeRobot Free** or **Better Stack Free** | 50 monitors / 5-min, or 10 monitors |
| Error tracking | **Sentry Developer** | 5,000 errors/month, 30-day lookback |
| Analytics, flags, session replay | **PostHog Free** | 1M events, 5k replays, 1M flag requests |

GreenPack's codebase is **34,390 lines** — comfortably inside SonarQube's 50,000-line free
ceiling, and it is a single-developer project, so Semgrep's 10-contributor cap will never bind.

**The real cost of the ₦0 path is not money, it is attention.** OWASP ZAP has to be pointed at
the site, run, and its findings read and acted on. Semgrep has to be wired into CI. That is a few
days of one person's time, and it is the honest answer to "how much does security cost?" at this
stage: **the tools are free; the reading of them is not.**

## 5.2 The modest paid path — roughly ₦112,000–144,000/month

These upgrades do not buy more *categories* of protection. They buy the removal of the human
bottleneck — more history, PR-blocking, and someone else's triage.

| Item | Per month | What it actually buys |
|---|---|---|
| **Sentry Team** | **₦34,600** | Unlimited seats, 10× the error quota, 90-day lookback. Highest-value single upgrade on this page. |
| **Semgrep Teams (Code)** *or* **Snyk Team** | **₦39,900** (Semgrep, per contributor) / **₦33,300** (Snyk, per contributing dev) | Lifts the 10-contributor / 5-project caps; findings block the PR instead of waiting to be read |
| **UptimeRobot Solo** | **₦12,000** | 1-minute checks instead of 5 — the difference between knowing and guessing |
| **Grafana Cloud Pro** (k6) | **₦25,300** + ₦200 per extra VUh | Load-test headroom beyond 500 VUh, for the launch rehearsal |
| **Checkly Starter** *(optional)* | **₦31,900** | Runs a real browser through login and checkout on a schedule, from 22 locations. Catches "the site is up but ordering is broken", which an uptime ping cannot. |
| **Total** | **₦111,800 – ₦143,700** | (₦143,700 – ₦175,600 with Checkly) |

**Two discounts worth claiming:** Checkly gives **30% off to startups under two years old**, and
Aikido offers up to **30% off**. Both are self-serve.

**Deliberately excluded, and why:** Aikido Basic at **₦466,000/mo**, Detectify Standard at
**₦3,827,000/yr**, Socket Team at **₦33,300/dev with a 5-developer minimum (so ≥₦166,000/mo)** and Datadog's
paid tiers are all priced for companies past product-market fit. Buying them now is buying
capacity GreenPack has no use for yet.

## 5.3 The human test — and the category that will not quote you a price

Automated tools find known patterns. A person finds the thing nobody has thought of. Before
GreenPack handles real payouts, one human-led test is worth more than a year of scanning.

| Provider | Published price |
|---|---|
| **Cobalt** — pentest-as-a-service, credit-based (1 credit = 8 tester-hours) | **₦4,657,000 per automated pentest** (offer requires completion before 31 Dec 2026). Credit packages quote-only. |
| **Aikido** — pentest assessment | **₦5,323,000** per assessment |
| **Burp Suite Professional** — if testing in-house | **₦664,000/year** (≈₦55,300/mo) |
| **HackerOne** | ❌ Nothing published — no rates, no minimums |
| **Bugcrowd** | ❌ Nothing published — "Get a Quote" only |
| **Intigriti** | ❌ All tiers say "Request pricing" |
| **YesWeHack** | ❌ `/pricing` returns HTTP 404 |

**This is the single most useful finding in this section: the bug-bounty marketplaces publish no
prices at all.** You cannot budget from their websites. Every number requires a sales
conversation, and the figures that circulate publicly (₦6,654,000–19,960,000+ for a full manual
engagement) are anecdotal, not published.

**Practical read for a pre-launch Nigerian marketplace:** a public bug-bounty program is the
wrong instrument. It requires triage capacity GreenPack does not have yet, and it pays out on a
schedule you do not control. A **fixed-scope engagement** — Cobalt's ₦4,657,000 test, or a freelance
pentester briefed on the specific flows that matter (login, vendor payouts, order creation) — is
cheaper, faster, and produces a report you can act on.

### What to point a tester at, specifically

GreenPack has four things that make it worth testing, and a tester should be told all four:

1. **The vendor/customer split.** Two accounts on one email address is an unusual design. The
   question is whether the synthetic vendor address (`v.<uuid>@vendors.greenpackdelight.com`) is
   ever reachable, guessable, or leakable.
2. **Row Level Security.** Supabase RLS is what stops vendor A reading vendor B's orders. A
   single missing policy is a data breach, and it will not show up in any automated scan.
3. **Payout authorisation.** Can a vendor change the bank account on someone else's payout?
   Can an amount be altered in flight?
4. **The WebView auth bridge** (see section 7.7). The OAuth hand-off between the mobile app and
   the browser is the most complex, least standard part of the whole build.

### Suggested sequence

| When | What | Cost |
|---|---|---|
| **Now** | Run the ₦0 path: Dependabot, Semgrep, SonarQube, ZAP against a staging deploy | ₦0 + a few days |
| **At launch** | Add Sentry Team, UptimeRobot Solo, one SAST paid tier | ≈₦86,500/mo |
| **Before public payouts** | One fixed-scope human pentest | ₦4,657,000 – ₦5,323,000 one-time |
| **After product-market fit** | Reconsider continuous scanning, maybe a bounty program | quote-only |

That is a defensible pre-launch security budget: **≈₦133,000/month plus one ₦4,657,000–4,000
engagement**, and it is honest about which parts are money and which are time.

## 5.4 What could not be verified in this section

| Item | Status |
|---|---|
| Dependabot free on **private** repos | GitHub's docs page does not mention billing or repo visibility. GitHub Free lists unlimited private repos, but the explicit statement was not found. **Verify.** |
| Burp Suite **Community** Edition being free | Not stated on either page fetched. Only "TRY FOR FREE" (a trial) and "BUY – ₦664,000" appear. Not confirmed. |
| Snyk free-tier test limits | Self-contradictory on the page: comparison table says 200 Code tests/mo; FAQ says Code 100 / Open Source 200 / IaC 300 / Container 100. Both quoted, neither resolved. |
| SonarQube Team price | Page says **₦45,200/mo**; its own FAQ says **₦42,600/mo**. Unresolved. |
| PostHog paid entry price | Page truncated before any paid tier rendered. Free tier is well documented; paid is not. |
| Datadog RUM pricing | Section cut off before rendering. |
| Intruder.io | Publishes no prices — model is "base fee plus a small fee-per-target". Not budgetable from the site. |
| YesWeHack | `/pricing` → HTTP 404. |
| Acunetix / Invicti | Never fetched. No pricing asserted. |
| Artillery, BlazeMeter, Loader.io, Locust | Never successfully fetched (Firecrawl rate-limited at ~12 req/min). Load-testing conclusions rest on k6 and Checkly alone. |
| LogRocket | Never fetched. |
| Cobalt credit rollover | Their page contradicts itself: the table says "up to 10%", the FAQ says credits "do not roll over". Get it in writing. |

All figures above were converted to naira from the prices the vendors themselves publish, and are snapshotted **17 September 2026**. SaaS security
pricing changes without notice and several of these vendors run frequent promotions.

# 6. Scaling to 10,000 and 20,000 users

The question this section answers: *what actually happens, and what does it cost, when the
traffic arrives.* The short answer is that **nothing dramatic happens, and no load balancer is
bought** — but two specific lines on the bill move, and one of them (video) can move faster than
revenue if it is not managed deliberately.

All figures below are from the vendors' own pricing pages, fetched **17 September 2026**.

## 6.1 The load-balancing question, answered directly

**GreenPack does not need to implement load balancing. It is already done, by both providers,
at no extra cost.**

| Layer | Who balances it | What you pay |
|---|---|---|
| The website (Vercel) | Vercel. Every request is served from serverless functions spread across their global network. There is no server to overload and no balancer to configure. | ₦0 — included in the ₦26,600 Pro plan |
| The database (Supabase) | Supabase, via **Supavisor** connection pooling, which sits in front of Postgres and fans thousands of app connections across a small number of real database connections. | ₦0 — included |
| The storage (images, video) | Supabase Storage or Cloudflare R2, both of which serve from a CDN. | ₦0 — included |

This is worth stating plainly because it is counter-intuitive: **load balancing is a cost you
would have had in 2015 and do not have in 2026.** Vercel and Supabase are usage-billed managed
services; "adding a machine" is not an operation either of them exposes to you.

### What scaling actually looks like, step by step

1. **The website needs nothing.** Vercel absorbs the traffic. Watch the *Fast Data Transfer* and
   *Edge Requests* meters — they are the only two that can produce a Vercel overage bill, and the
   included allowances are large (1 TB and 10M/month).
2. **The database gets a bigger machine.** Supabase compute is a dropdown, not a migration. You
   change Micro → Small → Medium in the dashboard and the instance resizes. This is *vertical*
   scaling, and for GreenPack's workload it is the correct first move: the app is read-heavy and
   the queries are simple.
3. **If reads become the bottleneck, add a read replica.** This is *horizontal* scaling for the
   database and it is the genuine answer to "how do I serve twice the readers." Supabase offers
   read replicas as an add-on — **but does not publish their price** on the pricing page. Treat
   this as quote-only and ask before planning around it.
4. **Add a cache before adding a replica.** A Redis cache remembers frequently-requested data
   (the shop list, category pages, featured vendors) so the database is asked once a minute
   instead of once per visitor. It is dramatically cheaper than a compute upgrade and it is the
   standard first move. See 6.3.
5. **If the database connection count is the problem, not CPU**, that is a pooling question and
   Supavisor already handles it. This is the failure mode that actually bites serverless apps —
   see 6.5.

## 6.2 The verified price ladder

### Supabase compute add-ons — the scaling dial

Billed **on top of** the ₦33,300 Pro plan, with a ₦13,300/month credit that covers the first Micro
instance:

| Size | Per month | Net of the ₦13,300 credit | Suitable for |
|---|---|---|---|
| **Micro** | ₦13,300 | **₦0** | Today. Fine to a few hundred users. |
| **Small** | ₦20,000 | **₦6,700** | ≈10,000 users |
| **Medium** | ₦79,800 | **₦66,500** | ≈20,000–50,000 users, or heavy read traffic |
| **Large** | ₦146,000 | **₦132,700** | 50,000+ users |
| XL | ₦279,000 | ₦265,700 | |
| 2XL | ₦546,000 | ₦532,700 | |
| 4XL | ₦1,277,000 | ₦1,263,700 | |
| 8XL | ₦2,488,000 | ₦2,474,700 | |
| 12XL | ₦3,726,000 | ₦3,712,700 | |
| 16XL | ₦4,964,000 | ₦4,950,700 | |

Micro through Medium are **shared** compute. Large and above are **dedicated**, 2–64 vCPUs with
1 GB to 256 GB RAM. GreenPack will not see Large for a long time.

### The overage rates that matter

**Supabase Pro** (included → rate beyond it):

| Resource | Included/month | Overage |
|---|---|---|
| Monthly active users | 100,000 | ₦4 per MAU |
| **Egress** (data sent to users) | **250 GB** | **₦120 per GB** |
| Cached egress | 250 GB | ₦40 per GB |
| File storage | 100 GB | ₦28 per GB |
| Disk | 8 GB | ₦170 per GB |

**On MAU:** the included 100,000 means GreenPack's 10,000–20,000 users are **not** an MAU cost
problem at all. The binding constraint is egress, not users.

**Vercel Pro** (per developer seat, ₦26,600/mo):

| Resource | Included/month | Overage |
|---|---|---|
| Fast Data Transfer | 1 TB | from ₦200 per GB |
| Edge Requests | 10M | from ₦2,700 per 1M |
| Function Invocations | (Pro allotment not published; Hobby shows 1M) | from ₦800 per 1M |
| Fluid Active CPU | (Hobby shows 4 hours) | from ₦170 per hour |
| Fluid Provisioned Memory | (Hobby shows 360 GB-hrs) | from ₦14 per GB-hr |

Pro also carries a **₦26,600 included credit** to spend across resources. Note the asymmetry: Vercel
includes **1 TB** of transfer where Supabase includes **250 GB**, so if a bandwidth bill appears
it will appear on Supabase first.

### Redis — the cache

Two providers, two billing models:

| | Upstash (pay-as-you-go) | Upstash (fixed) |
|---|---|---|
| Free tier | **500,000 commands/month**, 256 MB, 10 GB bandwidth | — |
| Rate | **₦270 per 100,000 commands**, ₦330 per GB storage, **no base fee** | 250 MB **₦13,300/mo** · 1 GB **₦26,600/mo** · 5 GB ₦133,000/mo |

Pay-as-you-go is the right shape here: no fixed cost while traffic is low, and the bill tracks
usage exactly. **5,000,000 commands/month costs ₦13,500** — which is also where the 250 MB fixed plan
sits (₦13,300), so the two models cross over almost immediately.

### Cloudflare R2 — the video answer

| | Standard | Infrequent Access |
|---|---|---|
| Storage | **₦20 / GB-month** | ₦13 / GB-month |
| Class A ops (writes) | ₦6,000 / million | ₦12,000 / million |
| Class B ops (reads) | ₦480 / million | ₦1,200 / million |
| **Egress** | **Free** | **Free** |

Free tier: 10 GB storage, 1M Class A, 10M Class B per month.

**The comparison that decides the video question.** Supabase Pro includes 250 GB of egress, then
charges ₦120/GB. R2 charges nothing for egress, ever.

| Monthly video viewing | Supabase cost | R2 cost | Difference |
|---|---|---|---|
| 250 GB | ₦0 (included) | ₦0 egress (+₦20/GB stored) | ≈ ₦0 |
| **500 GB** | 250 GB billable × ₦120 = **₦30,000** | **₦0** | **₦30,000** |
| **1 TB** | 774 GB billable × ₦120 = **₦92,900** | **₦0** | **≈ ₦92,900** |
| 5 TB | 4,874 GB × ₦120 = **₦584,900** | **₦0** | **≈ ₦584,900** |

Read that bottom row carefully. **At 5 TB of monthly video, Supabase egress alone costs more
than everything else in this document combined.** R2 is not a marginal saving; it is the
difference between video being a feature and video being the business model.

The migration is not free in effort — it means changing where uploaded video is written and
served from — but it is a bounded piece of work, and it should happen **before** vendors are
allowed to upload video directly, not after.

## 6.3 The 10,000-user model, with the arithmetic shown

**Assumptions** (stated so they can be challenged):
- 10,000 registered users, **4,000 monthly active**, ≈1,000 daily active.
- 20 page views per active user per month.
- 20,000 SMS notifications per month (delivery events).
- 5,000 AI support questions per month.
- Video still hosted externally (the current design) — video's own cost is modelled separately
  in 6.2 and is the single largest variable.

| Line | Arithmetic | Per month |
|---|---|---|
| Vercel Pro | flat | ₦26,600 |
| Supabase Pro | flat | ₦33,300 |
| Domain | ₦16,000/year ÷ 12 | ₦1,300 |
| **Fixed subtotal** | | **₦61,200** |
| Supabase compute → Small | ₦20,000 − ₦13,300 credit | ₦6,700 |
| Supabase egress | (500 − 250) GB × ₦120 | ₦30,000 |
| Upstash Redis | 5M ÷ 100k × ₦270 | ₦13,500 |
| Termii SMS | 20,000 × ₦6 | ₦120,000 |
| OpenRouter (AI) | 5,000 questions × ₦6 | ₦30,000 |
| Monitoring & security | Sentry ₦34,600 + UptimeRobot ₦12,000 + Semgrep ₦39,900 | ₦86,500 |
| **Growth subtotal** | | **₦286,700** |
| | **Total at 10,000 users** | **₦347,900 / month** |

**Plus, separately:**
- **Transaction fees** — 2% of sales through Flutterwave. At ₦10,000,000/month that is
  **₦200,000/month**. This scales with *revenue*, not with users, and is the correct
  thing to treat as a cost of sale rather than a cost of infrastructure.
- **Video**, if self-hosted: −₦0 on R2, or up to +₦92,900 per TB on Supabase.

## 6.4 The 20,000-user model

Same assumptions, doubled traffic, and the next compute step:

| Line | Arithmetic | Per month |
|---|---|---|
| Fixed (Vercel + Supabase + domain) | unchanged | ₦61,200 |
| Supabase compute → Medium | ₦79,800 − ₦13,300 credit | ₦66,500 |
| Supabase egress | (1,000 − 250) GB × ₦120 | ₦90,000 |
| Upstash Redis | 10M ÷ 100k × ₦270 | ₦27,000 |
| Termii SMS | 40,000 × ₦6 | ₦240,000 |
| OpenRouter (AI) | 10,000 × ₦6 | ₦60,000 |
| Monitoring & security | unchanged | ₦86,500 |
| **Total at 20,000 users** | | **₦631,200 / month** |

**The shape of this is the important part.** Going from 10,000 to 20,000 users — *doubling* —
moves the bill from ₦347,900 to ₦631,200. The fixed ₦61,200 does not move at all. What moves is compute
(+₦59,800), egress (+₦60,000), cache (+₦13,500), SMS (+₦120,000) and AI (+₦30,000) — every one of which is a
consequence of activity, not of headcount.

**SMS is the surprise.** In both models it is the single largest growth line, and it is the one
most likely to be underestimated because ₦6 per message reads as nothing. Forty thousand
messages is ₦240,000. Worth reviewing whether every notification genuinely needs an SMS, or
whether some should be push notifications through the app — which Google provides free.

## 6.5 The things that will actually break, and what to do about them

Scalability plans usually fail on something nobody listed. For this specific stack, these are the
four candidates, in likelihood order:

**1. Database connections, not CPU.** Serverless functions open a connection per invocation. A
traffic spike can exhaust Postgres's connection limit long before the CPU is stressed, and the
symptom is timeouts that look like the site being down. **This is what Supavisor pooling is for,
and it is already on.** The action is to confirm the app connects through the pooler (port 6543,
transaction mode) rather than directly (port 5432) for serverless paths.

**2. Video egress.** Covered above. The largest single financial risk in this document.

**3. Supabase's built-in email sender.** Supabase's own documentation states that the default
SMTP service is heavily rate-limited and **not intended for production**. GreenPack depends on
email for password resets and login codes — so at exactly the moment sign-ups spike, the login
codes stop arriving, and it looks like an authentication bug. A dedicated transactional email
provider (Resend and Postmark are the usual choices) is required before public launch.
*Not verified this session* — pricing was not fetched — but the free tiers at both providers are
in the low thousands of emails per month and paid tiers are in the ₦26,600/month range.

**4. Long-running API routes.** Vercel's serverless functions have an execution time limit. Any
route doing heavy work (bulk image processing, large reports) will silently fail under
production conditions having worked fine in development. Nothing in GreenPack's current route
list looks like it, but it is worth knowing the failure mode.

## 6.6 What could not be verified in this section

| Item | Status |
|---|---|
| **Supabase read replica pricing** | Not published anywhere on the pricing page. Quote-only. Ask before planning around it. |
| **Vercel Pro's included Function Invocations / Fluid CPU / memory** | The table shows only the *rate* in the Pro column; the included allotments shown (1M, 4 hrs, 360 GB-hrs) sit in the Hobby column. Pro's own allotment is not stated — only the ₦26,600 monthly credit. |
| **Supabase Team plan** | "from ₦797,000/month" — not relevant at this scale, but noted. |
| **Supabase PITR** (point-in-time recovery) | **₦133,000/month per 7 days of retention.** Real, published — and probably not worth it yet, since Pro already includes 7-day daily backups. |
| **Resend / Postmark transactional email pricing** | Not fetched. Free tiers and ≈₦26,600/month paid tiers are widely reported but not verified here. |
| **Supabase Storage pricing** | Not fetched. Relevant only if images move off Supabase Storage. |
| **Actual GreenPack usage per user** | Every assumption in 6.3 is a modelled estimate, not a measurement. The page-view, SMS and AI-question counts should be replaced with real numbers after the first month of live traffic — at which point this model becomes a forecast instead of a scenario. |

# 7. Getting it onto Google Play

## 7.1 The build approach: Capacitor 8, bundled, not remote

Capacitor wraps the existing web application in a native Android shell. Version 8 is current
(8.5.2, released 11 September 2026).

**The single most important architectural decision is `server.url`.** Capacitor offers a
config option that points the app at a live website instead of bundling the code. It is
tempting — it means every web deploy is instantly live in the app with no store review. The
Capacitor documentation annotates it explicitly:

> *"Load an external URL in the Web View. This is intended for use with live-reload servers.
> **This is not intended for use in production.**"*

The same warning sits on `cleartext` and `allowNavigation`.

**Decision: bundle the Next.js static export locally.** `output: "export"` in
`next.config.ts`, `webDir: "out"` in `capacitor.config.ts`. Use `server.url` only for
live-reload during development.

Reasons, in order of weight:

1. **A remote wrapper is the classic "rejected app."** Both stores refuse apps that are
   visibly just a website in a frame. A bundled app with real native features is the thing
   that gets approved.
2. **A deploy bug would brick every installed copy instantly**, with no rollback and no way to
   serve a fix to older app versions.
3. **It cannot work offline at all** — no bundled fallback.
4. **Plugin behaviour degrades.** Capacitor's plugins depend on the local-scheme WebView; a
   fully remote load pushes the app toward plain-WebKit behaviour, which is what the store
   policies are designed to catch.

If post-release web updates are wanted later, the correct answer is a **live-update service**
(Capgo, or Ionic Appflow) which ships *signed* bundles with rollback — not `server.url`.

### Build prerequisites

| Target | Requirement |
|---|---|
| Core | Node.js 22+ |
| Android | **Android Studio 2025.2.1+**, Android SDK Platform API 24+ (JDK is bundled — do not install separately) |
| iOS *(if added)* | **macOS required**, Xcode 26.0+ |

The Android build needs Android Studio locally. There is no way around this — or a paid cloud
build service (Ionic Appflow, EAS, Bitrise, GitHub Actions).

### Plugins needed

Every plugin below is **first-party** — no third-party dependency:

| Need | Plugin |
|---|---|
| Push notifications | `@capacitor/push-notifications` |
| Camera / image picker | `@capacitor/camera` |
| Geolocation (courier matching) | `@capacitor/geolocation` |
| Deep links / OAuth return | `@capacitor/app` (`appUrlOpen` listener) |
| In-app browser (OAuth, WhatsApp) | `@capacitor/inappbrowser` |
| Splash screen | `@capacitor/splash-screen` |
| Status bar | `@capacitor/system-bars` (new in 8), `@capacitor/status-bar` for legacy |
| Filesystem | `@capacitor/filesystem` |
| Also useful | Browser, Share, Preferences, Network, Keyboard, Haptics, App Launcher |

## 7.2 One-time costs

| Item | Cost |
|---|---|
| Google Play Console registration | **₦33,300 one-time.** No annual renewal. Unlimited apps. |
| Capacitor, Bubblewrap, PWABuilder | **₦0** |
| Android Studio, SDK, JDK | **₦0** |
| Signing keystore | **₦0** — self-generated |
| **Total tooling** | **₦33,300** |

## 7.3 The account-type decision — and its deadline

**Google does not allow converting a personal Play account into an organisation account
afterwards.** This must be decided before opening the account.

| | Personal account | Organisation account |
|---|---|---|
| Cost | ₦33,300 | ₦33,300 |
| Requirements | Government photo ID, proof of address | Registered business + **D-U-N-S number** |
| 12-tester / 14-day rule | **Applies** | **Exempt** (see 7.5) |
| D-U-N-S lead time | — | **Reportedly 28–30 days** |
| Time to first publish | **+14 days minimum** | Days |

**Recommendation: if GreenPack is or will be a registered company, open the organisation
account.** The D-U-N-S number is free from Dun & Bradstreet; the CAC registration is a cost
the business needs regardless. The 14-day testing window is pure calendar time that cannot be
compressed, and it is the single most common reason first launches slip by a month.

## 7.4 The deadline that has already passed

**New apps and app updates must target Android 16 (API level 36) or higher. The deadline was
31 August 2026 — seventeen days ago.**

- An extension to **1 November 2026** can be requested through Play Console (via
  Notifications).
- Existing apps must target API 35+ to remain available to new users on newer Android.

**Action:** whatever `targetSdkVersion` Capacitor 8 generates in `android/variables.gradle`
must be confirmed as **36+** before the first upload. This was not verified against
Capacitor's documentation and needs checking in the generated project. A submission that
misses it is rejected outright.

## 7.5 Developer verification — the biggest 2026 change

Google is rolling out mandatory developer verification. Current state:

- Rollout to all developers began **30 March 2026**.
- **30 September 2026** — apps must be registered by verified developers to install from
  selected app stores onto certified devices in **Brazil, Indonesia, Singapore, Thailand**.
- Unregistered Play apps face **removal from Google Play**.
- **2027** — expands globally to all apps on certified devices. No exact date announced.
- If Play identity verification was already passed, it does **not** need repeating.

*Reported document requirements (secondary sources, not confirmed on Google's own docs):*
government-issued photo ID (unexpired), proof of address dated within 90 days at a **physical
street address** — PO boxes rejected — and phone verification. The name on the ID must exactly
match the Play Console profile. Processing quoted at 1–5 business days.

**Action:** begin verification early. It is free, but it gates publishing.

### The 12-tester / 14-day rule, in full

Confirmed verbatim on Google's help page:

> *"At least 12 testers must be opted in to your closed test when you apply for production
> access, and they must have been opted in **continuously for the preceding 14 days**."*

- Applies to **new personal developer accounts created after 13 November 2023.** (The original
  rule required 20 testers; it was reduced to 12.)
- The 14 days must be **consecutive**. If a tester opts out and back in, that tester's clock
  restarts.
- The clock starts once 12 testers are opted in. Testers count even if they uninstall after
  opting in.
- Meeting 14 days does **not** auto-publish — production access must be applied for
  separately, with questions answered about the test.

**The organisation exemption is real but defined by omission.** Google's article only ever
names *personal* accounts, so organisation accounts fall outside it in practice, and Google
staff confirm this on the support forum. No Google document states "organisation accounts are
exempt" in those words. **Verify the exemption inside your own organisation account before
building a launch plan around it.**

## 7.6 The rejection risks, ranked

**Risk 1 — "limited functionality" (Google).** Google's policy:

> *"Apps that crash, do not have the basic degree of adequate utility as mobile apps, lack
> engaging content, or exhibit other behavior that is not consistent with a functional and
> engaging user experience are not allowed on Google Play."*

Note Google's wording never says "WebView" or "wrapper" — enforcement runs through the
**limited functionality** clause. Bundled assets plus real native plugins is the defence.

**Risk 2 — login wall with no demo credentials.** GreenPack's app requires sign-in. A
reviewer hitting a login wall with no way past it will reject for broken functionality.
**Working demo credentials must be supplied in the "App access" section of Play Console.**

**Risk 3 — Apple's 4.2, if iOS is added later.** Stricter than Google:

> *"Your app should include features, content, and UI that elevate it beyond a repackaged
> website... If your App doesn't provide some sort of lasting entertainment value or adequate
> utility, it may not be accepted."*

Apple's own rejection boilerplate says the reviewer's operational test is: *"if the app can
run on a browser as web pages, it does not meet minimum functionality."* Native push, camera,
geolocation, share and offline capability are what clear this.

**Risk 4 — the Data Safety form.** Mandatory for every published app, **including apps that
collect no data at all** (which must still file the form and link a privacy policy). Only
apps exclusively on the internal testing track are exempt. GreenPack must declare: name,
email, phone, address, user IDs, purchase history, location (courier matching), photos
(camera), and the third parties data is shared with — **Supabase, Termii, Flutterwave**. These
map directly onto whichever plugins are installed.

**Risk 5 — privacy policy.** Required for every app, linked in Play Console at a **publicly
accessible HTTPS URL**. HTTP URLs are rejected.

## 7.7 The OAuth problem — the hardest technical issue in the build

This is the phase-3 risk flagged in section 3.2, now confirmed.

**Google OAuth does not work inside an embedded WebView.** It must be pushed out to the system
browser and returned via a **Universal Link / App Link**. Custom URL schemes
(`com.greenpack.app://`) are explicitly documented as not working for OAuth, and passing
sensitive data through them is a security hole.

Capacitor's own guidance confirms this: use Universal Links / App Links for OAuth returns,
with `App.addListener('appUrlOpen', ...)` as the documented return point.

**Why this matters disproportionately for GreenPack specifically:**

The platform's session model is **host-only cookies**. `greenpackdelight.com` and
`vendor.greenpackdelight.com` deliberately hold *independent* sessions — that is a designed
feature (CLAUDE.md rule 1: sign-out is always `scope: "local"`, never `"global"`).

A Google OAuth round trip that *leaves the WebView* and returns via a deep link lands in **a
different cookie jar than the WebView**. The session will appear to simply vanish. This is not
a bug in the existing code — it is a structural collision between a web-first session design
and a native app shell.

**The work this creates:**

1. Register **both** platform redirect URIs in Google Cloud Console — the Android package name
   + SHA-1 fingerprint, *and* the iOS bundle ID.
2. Exchange the returned OAuth code for a session server-side, then **inject that session back
   into the WebView context**. This is bespoke code with no off-the-shelf answer.
3. Or: move the native app to **token-based auth** rather than cookie-based sessions, which is
   a larger change but architecturally cleaner for a mobile client.
4. Serve `/.well-known/assetlinks.json` with the correct signing fingerprint (see 7.8).

**This is where the build's cost uncertainty lives.** It is the reason the token estimate in
section 3 carries a wide band rather than a single number.

## 7.8 Deployment checklist, in order

**Before writing any code**

1. Decide personal vs organisation Play account. **This cannot be changed later.**
2. If organisation: apply for the **D-U-N-S number** (28–30 days) and confirm CAC registration.
3. Begin Google Play **developer verification**.
4. Create the Google Cloud OAuth client with Android (package name + SHA-1) and iOS (bundle
   ID) redirect URIs.

**Building**

5. `output: "export"` in `next.config.ts`; `webDir: "out"` in `capacitor.config.ts`.
6. `npx cap add android`; install the first-party plugins from 7.1.
7. **Confirm `targetSdkVersion` ≥ 36** in `android/variables.gradle`.
8. Generate the signing keystore; **back it up somewhere you will still have in five years.**
   Losing it means you can never update the app under the same listing.
9. Build the AAB: `./gradlew bundleRelease`.

**Play Console setup**

10. Upload to the **internal testing** track first — fastest feedback, no Data Safety
    requirement.
11. Complete **App content**: privacy policy URL (HTTPS), Ads declaration, **App access demo
    credentials**, content rating questionnaire, target audience, **Data Safety form**.
12. Upload store assets: 512×512 icon, 1024×500 feature graphic, phone screenshots (minimum
    2, up to 8).

**Testing and launch**

13. If a **personal** account: start the **closed test with 12 testers immediately** and let
    the 14 days run. Do not wait until the app is finished — the clock only needs testers
    opted in.
14. Fix crashes, then apply for **production access** and answer Google's questions about the
    test.
15. Publish.

### The deep-link files

**Android App Links** — `https://greenpackdelight.com/.well-known/assetlinks.json`, containing
the package name and the **SHA-256 fingerprint of the key the APK was actually signed with**.

> **The #1 failure mode:** if **Play App Signing** is enabled, Google re-signs the app with a
> *different* key. **Google's** fingerprint must be added, not just the upload key's, or
> verification fails silently — the app works, but links open in the browser instead.

**iOS Universal Links** (if iOS is added) — `https://greenpackdelight.com/.well-known/apple-app-site-association`,
no file extension, HTTPS, **no redirects**, `application/json` content type. Apple fetches it
through its own CDN, so changes propagate slowly.

Both files are **free** — same domain, same hosting.

## 7.9 If iOS is added later

| Item | Cost | Note |
|---|---|---|
| Apple Developer Program | **₦132,000/year** | Recurring, unlike Google's one-time fee |
| Mac hardware | **₦798,000+** | Required — Xcode runs only on macOS |
| App Store commission | **0%** | Real-world services are exempt (see 7.10) |
| Small Business Program | 15% instead of 30% | For digital goods. Eligibility threshold unverified |

**Four iOS-specific requirements that do not exist on Android:**

1. **Sign in with Apple (Guideline 4.8).** *If the app offers Google sign-in, it must also
   offer an equivalent privacy-preserving option.* Apple enforces this in practice, and
   rejection under 4.8 is common.
   > **This is a real integration risk, not a checkbox.** Sign in with Apple returns a
   > **private relay email** (`xxx@privaterelay.appleid.com`) and only returns the user's name
   > and email **on first authorization**. The existing `vendor-identity.ts` and
   > `handle_new_user()` logic — which prefers `user_metadata.contact_email` over `new.email` —
   > must handle a private-relay address correctly, or vendor accounts created through Apple
   > will be given an **unroutable `profiles.email`**.

2. **In-app account deletion (Guideline 5.1.1(v)).** Apps supporting account creation must let
   users delete their account **from inside the app**, not via a support email. GreenPack has
   both customer and vendor account creation.

3. **Review time.** Apple says 90% of submissions are reviewed within 24 hours. Community
   trackers show first submissions routinely taking **2–14 days**. Budget for the pessimistic
   end.

4. **A Mac.** No way around it.

## 7.10 The commission position, confirmed on both stores

**Google** — physical goods and real-world services are exempt from Play billing.

**Apple — Guideline 3.1.3(e), verbatim:**

> *"If your app enables people to purchase physical goods or services that will be consumed
> outside of the app, you must use purchase methods **other than** in-app purchase to collect
> those payments, such as Apple Pay or traditional credit card entry."*

Note the wording: this is a **requirement to use external payment**, not merely a permission.
It is the exact inverse of the digital-goods rule. Laundry, barbering, phone repair, fashion
and food delivery are all real-world services consumed outside the app.

**Flutterwave stays exactly as it is. Do not route marketplace payments through IAP.**

**The boundary to watch:** anything that becomes a *digital* good — a vendor subscription
tier, a promoted listing, premium content — falls under 3.1.1 and requires IAP at 15–30%. Also
relevant if the model evolves: 3.1.3(d) Person-to-Person Experiences and 3.1.3(b) Multiplatform
Services.

## 7.11 Alternatives considered

| Approach | Verdict |
|---|---|
| **Capacitor 8, bundled** | ✅ **Recommended.** Only option serving both stores from one codebase. Lowest 4.2 risk. ₦33,300 + ₦132,000/yr. |
| **Expo / React Native** | ❌ Requires *porting* 34,390 lines, not wrapping them. Only wraps via `react-native-webview`, which lands in the same minimum-functionality position with more work. EAS Build: free (15 Android + 15 iOS builds/mo), Starter ₦25,300/mo, Production ₦265,000/mo. |
| **TWA / Bubblewrap / PWABuilder** | ⚠️ **Free tooling, Android only.** Produces nothing for iOS. No native plugins, no native push, weaker camera/geolocation UX. **Higher** rejection risk — it is definitionally a browser tab. Genuine option if Android-only is acceptable and the app is already a strong PWA. Instant web deploys, no review delay. |
| **Flutter** | ❌ Full rewrite. Three to five times the cost. No advantage here. |

## 7.12 What could not be verified

| Item | Status |
|---|---|
| Google's own documentation of the **organisation-account exemption** from 12-tester testing | Defined by omission only; forum staff confirm it. Not stated affirmatively in Google's docs. |
| Play verification **document list** | Secondary sources only. |
| **Capacitor 8's default `targetSdkVersion`** | Not on the docs. **Check `android/variables.gradle`.** |
| Whether **COVID/health declarations** remain in Play Console in 2026 | Likely retired; unconfirmed. |
| Any **new 2026 App content declaration fields** beyond Data safety | None found. |
| **Apple Small Business Program** ₦1,300M threshold | Apple confirms the 15% rate; the threshold came from secondary sources. |
| **Guideline 4.7** body text | Not read verbatim. 4.2 is the operative wrapper rule; 4.7 is secondary. |
| **Google's OAuth embedded-WebView prohibition** on Google's own docs | Strongly implied by Capacitor's and Privy's guidance; the Google policy page itself was not fetched. Treat as high-confidence but re-verify against Google Identity docs. |
| Expo free-tier **build counts** | Secondary sources; not confirmed on expo.dev/pricing. |
| **Apple first-submission review time** | Apple says "<24h for 90%"; community trackers show 2–14 days. Plan for the pessimistic end. |

---

# 8. Platform glossary — what every service does

Arranged by whether you already run it or will need it. Each entry says what the thing *is*
in plain language, because a cost line you don't understand is a cost line you can't defend.

## Already running

### Hosting and infrastructure

**Vercel** — *the building the website lives in.* Hosting for `greenpackdelight.com` and
`vendor.greenpackdelight.com`. It serves the pages, runs the server-side code, and distributes
everything across a global network so a visitor in Lagos and a visitor in London both get a fast
response. Both hosts are **one deployment** — no second hosting bill. **₦26,600/month** (Pro; the
Hobby tier is explicitly for "personal, non-commercial use" and is therefore not licensed here).

**Supabase** — *the filing cabinet, the security guard, and the storeroom, in one product.* Three
services that used to require three vendors:
- **PostgreSQL database** — every shop, service, product, order, delivery, review and profile.
- **Auth** — passwords, one-time codes, "Sign in with Google", and the session cookies that keep
  someone signed in.
- **Storage** — the shop photographs vendors upload.
- **Row Level Security (RLS)** — the rule engine inside the database that decides who may read
  which row. This is what stops vendor A seeing vendor B's orders. It is enforced by the database
  itself, not by the application, which is why a bug in the app cannot leak data.
₦33,300/month (Pro; the free tier pauses a project after one week of inactivity, which is fatal once
real orders are in it).

**GitHub** — *where the code lives and its version history.* Also runs Dependabot, which watches
the third-party libraries GreenPack depends on and opens a pull request automatically when one
has a known security flaw. **₦0** (Free tier; unlimited public and private repositories).

**Termii** — *the messenger.* Sends Nigerian SMS: a courier is alerted to a new delivery job, a
customer is told the courier is on the way, a vendor is told the courier has arrived. Rates are
**not published** — Termii directs you to sales for a rate card. The ₦4–8 per message used in
this document is an estimate from market context, not a quote.

### Payments and commerce

**Flutterwave** — *the cashier and the payroll clerk.* Collects money from customers and pays
vendors their share. Not a subscription — **2% of each transaction, uncapped**. GreenPack's
vendor payouts are built on Flutterwave, so switching providers is a project rather than a
setting.

**Paystack** — *the alternative cashier.* **1.5% + ₦100, capped at ₦2,000.** Identical to
Flutterwave on small orders and dramatically cheaper on large ones: on ₦500,000, Flutterwave
takes ₦10,000 and Paystack takes ₦2,000. The two cross over at **₦20,000**. Worth a serious
conversation if GreenPack expects high-value orders.

### AI and data

**OpenRouter** — *the AI assistant's switchboard.* Routes requests to AI models and bills per
use. Powers the support chat that answers customer questions before handing off to a human. The
**free tier allows 50 requests/day** — a ceiling that will be hit silently. A one-time **₦13,300**
credit raises it to 1,000/day.

**Firecrawl** — *the researcher.* Reads web pages and extracts structured data from them. Used
for research and data gathering. **₦25,300/month** on the Hobby plan — 5,000 pages a month.
The free tier covers 1,000 pages, which real research work exhausts in days.

### Domain and identity

**Domain registration** — `greenpackdelight.com`, renewed annually, ≈**₦16,000/year**.

**Google Workspace** *(if used)* — email on the custom domain (`support@greenpackdelight.com`
rather than a Gmail address). Not modelled in this document's totals; **pricing not verified**.

## Adding for the app

Everything below is new because the app exists. None of it replaces anything above.

**Google Play Console** — *the shop you publish the Android app in.* One-time **₦33,300**
registration, never charged again. Also the place where the app's listing, screenshots, privacy
declarations and staged rollouts are managed.

**D-U-N-S number** — *a free business identity number from Dun & Bradstreet.* Required if the
Play account is registered as an **organisation** rather than a person. Takes a few days to
issue. **₦0.** Worth the wait: organisation accounts are exempt from the 12-tester/14-day rule
that delays most first launches (section 7.5).

**Capacitor 8** — *the wrapper that turns the website into an installable Android app.* It puts
the existing web application inside a native shell, so the same code serves the website and the
app. **₦0** — open source. Chosen over React Native and Flutter precisely because it *wraps*
GreenPack's 34,390 lines instead of requiring them to be rewritten.

**Apple Developer Program** — *the equivalent of the Play Console, for iPhone.* **₦132,000/year**,
recurring. Only relevant if iOS is added; the decision is deferred, not made.

**Push notifications (FCM)** — *free messages from the app to a user's phone.* Google's own
service, no third party needed, **₦0**. The obvious long-term replacement for some of the SMS
volume in section 6.

**App signing key** — *the certificate that proves future updates to the app come from you.*
Generated locally, **₦0**, but must be backed up: losing it means losing the ability to update
the app under the same listing.

**App icon, splash screen, screenshots** — **₦120,000.** A designer on Fiverr or Upwork charges
about that for the full set: app icon, feature graphic and phone screenshots.
Play requires a specific set of sizes and a feature graphic.

## Adding as you grow

None of these is needed today. Each is listed with the trigger that makes it worth buying.

**Redis (Upstash)** — *a cache: short-term memory that sits in front of the database.* It
remembers frequently-requested information — the shop list, category pages, featured vendors —
so the database is asked once a minute instead of once per visitor. **Buy when:** pages slow down
under load, or the database's CPU sits high while running the same simple queries. Free tier is
500,000 commands/month; beyond that **₦270 per 100,000 commands**, or ₦13,300/month for a fixed
250 MB instance.

**Cloudflare R2** — *storage with no bandwidth bill.* S3-compatible object storage, which is
where videos and images live. Its pricing is the reason it is in this document: **egress is
free, permanently**, against Supabase's **₦120/GB**. **Buy when:** vendors are allowed to upload
video directly. That is the trigger, and it should be a deliberate decision made *before* the
feature ships, not a reaction to the first large bill.

**Cloudflare Images / Stream** *(alternative)* — managed image resizing and video transcoding and
delivery. Relevant only if Cloudflare becomes the storage layer anyway. **Pricing not verified.**

**Sentry** — *error tracking: it catches crashes in production.* When something breaks for a real
user, Sentry records the error, the stack trace and what the user was doing. Without it,
production failures are invisible until someone complains. Free tier: 5,000 errors/month.
**Team: ₦34,600/month.** The highest-value paid upgrade in the security section.

**UptimeRobot** — *an alarm that goes off when the site is down.* Pings the site on a schedule
from outside and alerts by email or SMS. **Free** (50 monitors, 5-minute checks). **Solo
₦12,000/month** for 1-minute checks.

**Better Stack** — *uptime, logs, on-call and a public status page in one product.* More than
GreenPack needs now, but the natural upgrade if logs and incident management are ever wanted in
one bill. Free tier is unusually generous (10 monitors, 100,000 exceptions/month, 3 GB logs).

**Checkly** — *a robot that walks through the site like a customer.* Unlike a plain uptime ping,
it actually loads a browser, signs in and adds something to a cart, on a schedule. Catches "the
site is up but ordering is broken." **Hobby free**, **Starter ₦31,900/month**, and **30% off for
startups under two years old.**

**Semgrep** — *a code scanner.* Reads the source and flags risky patterns before they ship.
**Free Edition** covers ≤10 contributors and ≤10 private repos — more than enough. **Teams
₦39,900/month per contributor.**

**Snyk** — *a dependency scanner, with an IDE plugin.* Same job as Dependabot but with a richer
interface and a broader database. Free tier: 5 projects. **Team from ₦33,300/month per contributing
developer.**

**SonarQube Cloud** — *continuous code quality and security review.* Comments on pull requests
with new issues. **Free forever for private projects up to 50,000 lines** — GreenPack's 34,390
lines fit comfortably.

**Socket.dev** — *supply-chain security.* Watches the *behaviour* of third-party packages to
catch malicious ones, not just known CVEs. Free tier is unlimited. **Team is ₦33,300/dev with a
5-developer minimum**, so a solo project effectively pays ₦166,000/month — worth knowing before
clicking upgrade.

**OWASP ZAP** — *an automated attacker for your own site.* The standard free dynamic scanner. It
crawls the running application and attempts known attacks against it. **₦0 no paid tier exists.**
The cost is the time to run it and read the results.

**k6 (Grafana Cloud)** — *a load test: it simulates thousands of visitors to see where the site
breaks.* Billed per virtual-user-hour. **Free tier: 500 VUh/month**, which is ~3,000 simulated
users for ten minutes. **Pro ₦25,300/month + ₦200/VUh.**

**PostHog** — *product analytics, session replay, feature flags and A/B tests.* Reveals which
features are used, where people give up, and what error rates look like — and its error tracking
overlaps with paid tiers elsewhere. Free tier: 1M events, 5k replays, 1M flag requests per month.

**Cobalt** — *pentest-as-a-service.* You buy credits (1 credit = 8 hours of human testing).
**₦4,657,000 per automated pentest**, credit packages quote-only.

**Bug bounty platforms — HackerOne, Bugcrowd, Intigriti, YesWeHack** — *crowd-sourced security
testing: many independent researchers, paid per valid finding.* **None of them publishes prices.**
A bounty program also requires triage capacity GreenPack does not have yet. Not recommended at
this stage; listed so the names are recognisable when a larger company asks about them.

**Resend / Postmark** — *transactional email: password resets, login codes and order
confirmations.* Needed because Supabase's built-in email sender is rate-limited and documented as
not for production use. **Pricing not verified this session** (free tiers are in the low thousands
of emails/month; paid tiers ≈₦26,600/month).

**A transaction SMS shortcode / Sender ID** — *so messages arrive from "GreenPack" rather than a
random number.* Nigerian networks require sender-ID registration; delivery rates are materially
better with one. **Pricing not verified.**

---

# 9. Cost traps — things that look free and are not

Every item here has two properties in common: **it costs nothing right up until the moment it
matters**, and **it fails silently**. None produces an error message. That combination is why
they are worth their own section.

### 1. Vercel Hobby is free and not licensed for this

The free tier works perfectly and is explicitly "for personal, non-commercial use." GreenPack
takes payments, so the ₦26,600 Pro plan is **required, not optional**. The trap is that nothing
breaks if you stay on Hobby — you are simply unlicensed, and Hobby is also capped: a free account
"is limited to the usage caps and cannot purchase additional usage," so a traffic spike does not
produce a bill, it produces a **cut-off**.

### 2. Supabase free pauses the project

Free projects are **paused after one week of inactivity**. A marketplace with a quiet week gets
its database put to sleep, and the next visitor sees a broken site. Pro also adds daily backups,
which is the real reason to be on it once orders exist.

### 3. OpenRouter's 50 requests/day

The free AI allowance is 50 questions per day. At 10,000 users the assistant stops answering —
with **no error surfaced anywhere**. A one-time ₦13,300 raises it to 1,000/day. This is the cheapest
fix in the entire document and the most likely to be forgotten.

### 4. Video bandwidth

Free until it is not, and then it is the largest line on the bill. Supabase: **₦120/GB**.
Cloudflare R2: **₦0**. At 5 TB of monthly video that is a **₦584,000/month** difference for the same
service. Decide before video uploads are switched on.

### 5. Google's 12-tester / 14-day rule

Not a fee. A **delay** — and it only starts counting once 12 real people have actually installed
the app. The clock resets if the count drops. Founders routinely lose three to four weeks without
having seen it coming. Organisation accounts with a D-U-N-S number are exempt.

### 6. You cannot convert a personal Play account to an organisation account

The decision is permanent. Converting means opening a **new** account with a new listing and a
new app ID — effectively starting over, and losing the install base. Make the call before paying
the ₦33,300.

### 7. The already-passed API 36 deadline

Google's target-API-level deadline was **31 August 2026**, and today is 17 September 2026. New
submissions targeting the older level are already outside the window; an extension to
**1 November 2026** is requestable. Covered in section 7.4.

### 8. Facebook login cannot work in the app as it stands

Facebook's policy forbids OAuth inside an embedded WebView, and Capacitor's WebView is exactly
that. This matters because the platform's session cookies are **host-only** by design — the
mechanism that keeps the customer and vendor sessions independent. Routing sign-in through the
system browser to satisfy Facebook creates a **cookie-jar collision** that can undo that
separation. The full analysis is in section 7.7; the point here is that it is a *design*
problem with a cost, not a configuration toggle.

### 9. Store commission, the moment anything digital is sold

Real-world services are exempt from the 15–30% commission on **both** stores — that is the single
best piece of news in this document. But the exemption is defined by *what is sold*. A boosted
listing, a featured placement or a vendor subscription sold **inside the app** is a digital
product, and it falls back under commission. The business model, not the platform, decides this.

### 10. Supabase's built-in email sender

Documented as rate-limited and **not for production**. GreenPack sends login codes and password
resets by email. At the moment sign-ups spike, those emails stop arriving and it presents as an
authentication bug. A dedicated provider is required before public launch.

### 11. Currency

Every service above bills in a foreign currency. When the naira weakens, the naira cost of an unchanged
subscription rises. A 20% move in the exchange rate is a 20% rise in the hosting bill, with no
change in the business.

### 12. "Free" security tools whose real cost is attention

Dependabot, Semgrep, SonarQube, Socket, ZAP and k6 are all genuinely free. **None of them reads
its own output.** A scanner nobody runs, or whose findings nobody acts on, provides exactly zero
security while creating the impression of it. The honest budget line is a few days of somebody's
time, every few weeks, forever.

---

# 10. Assumptions, sources and open questions

## 10.1 Global assumptions

| Assumption | Value | Note |
|---|---|---|
| Exchange rate | **₦1,330.70 per US$1** | The rate every figure in this document was converted at. A working rate, not a live quote — the naira cost moves with it. |
| Registered users at scale | 10,000 and 20,000 | The two figures requested. |
| Monthly active fraction | 40% | Modelled, not measured. |
| Page views per active user | 20/month | Modelled. |
| SMS per month at 10k | 20,000 | One per delivery event. |
| AI questions per month at 10k | 5,000 | Modelled. |
| Video | Hosted externally (current design) | Video cost modelled separately in 6.2. |
| Codebase size | 207 files, 34,390 lines, 17 migrations | Measured from the repository, 17 Sep 2026. |
| Build duration | 1–2 months | Estimate, section 3. |

## 10.2 Sources

**Verified directly from the vendor's own pricing page, 17 September 2026:**

| Figure | Source |
|---|---|
| Vercel Pro ₦26,600/seat; 1 TB transfer, 10M edge requests included; ₦200/GB, ₦2,700/1M overages; Hobby non-commercial | vercel.com/pricing |
| Supabase Pro ₦33,300; 100k MAU, 250 GB egress, 8 GB disk included; ₦120/GB egress; compute ladder Micro ₦13,300 → 16XL ₦4,964,000; PITR ₦133,000/7 days; Team from ₦797,000 | supabase.com/pricing |
| Cloudflare R2 ₦20/GB-month; free egress; ₦6,000/1M Class A; free tier 10 GB | developers.cloudflare.com/r2/pricing |
| Upstash Redis: free 500k commands, 256 MB; ₦270/100k commands PAYG; fixed 250 MB ₦13,300 | upstash.com/pricing/redis |
| Anthropic model pricing: Opus 5 ₦6,700/₦33,300 Sonnet 5 ₦2,700/₦13,300 Haiku 4.5 ₦1,300/₦6,700 per MTok; cache read ≈0.1×, write ≈1.25× | Anthropic model documentation |
| Claude Code plans: Pro ₦26,600/mo, Max 5x ₦133,000/mo, Max 20x ₦266,000/mo | Three independent sources, Sept 2026 |
| Ninja KYC rate card: full vendor check ₦1,050 | Ninja published pricing |
| Security tooling: Snyk, Semgrep, SonarQube, Socket, Aikido, Sentry, Datadog, Better Stack, UptimeRobot, Checkly, Grafana k6, PostHog, Cobalt, Burp Suite | Each vendor's own pricing page, 15–17 Sept 2026 |
| Google Play ₦33,300 registration; Apple ₦132,000/year | Google Play and Apple Developer published fees |

**Researched but NOT verifiable from the vendor:**

| Item | Why |
|---|---|
| **Termii SMS rates** | Not published. Termii's page states "Rates vary by destination and channel" and directs to sales. **The ₦4–8/message figure used throughout this document is a market estimate, not a quote.** Confirm before relying on it. |
| Seamfix / VerifyNow KYC | No pricing, product or onboarding data found at all. |
| Smile ID, Flutterwave, Youverify per-check KYC prices | None published. |
| HackerOne, Bugcrowd, Intigriti, YesWeHack | Quote-only. Intigriti shows "Request pricing" on every tier; YesWeHack's pricing page returns HTTP 404. |
| Intruder.io | Publishes plan names only; the model is "base fee plus a small fee-per-target". |
| Supabase read replicas | Not on the pricing page. Quote-only. |
| Resend / Postmark | Not fetched this session. |
| Acunetix / Invicti, Artillery, BlazeMeter, Loader.io, Locust, LogRocket | Not successfully fetched (Firecrawl rate-limited at ~12 requests/minute). No pricing asserted for any of them. |
| Google Workspace | Not fetched. |

## 10.3 Known internal conflicts, left visible

These are places where sources disagree. They are listed rather than silently resolved, because
each could change a budget line:

| Conflict | Positions |
|---|---|
| **Snyk free-tier limits** | Pricing table says 200 Code tests/month; the FAQ on the same page says Code 100 / Open Source 200 / IaC 300 / Container 100. |
| **SonarQube Team price** | Page says **₦45,200/month**; its own FAQ says **₦42,600/month**. |
| **CAC business-name registration** | Sources conflict: **₦11,000** vs **₦20,000**. |
| **Cobalt credit rollover** | Comparison table says "up to 10%"; the FAQ says credits "do not roll over". |
| **NIMC change of date of birth** | One source says ₦15,000, another ₦16,000. |
| **Vercel Pro included function invocations / Fluid CPU** | The table shows rates in the Pro column but the included allotments only in the Hobby column. Pro's own allowance is not published. |
| **Apple first-submission review time** | Apple claims "<24h for 90%"; community trackers report 2–14 days. Plan for the pessimistic end. |

## 10.4 The recommend-before-you-commit checklist

The five decisions in this document that are **hard or impossible to reverse.** Each one should
be made deliberately, and each is cheaper to get right now than to fix later:

1. **Play account type — personal or organisation.** Cannot be changed afterwards.
2. **Cloudflare R2 for video — before video uploads ship.** A migration afterwards is real work
   and a real cost.
3. **Whether anything digital is ever sold in the app.** Store commission is 0% or 15–30%, and
   the difference is decided by the business model, not the technology.
4. **The vendor/customer identity split.** Already built and deliberately designed (two accounts
   on one email). Any change to it touches authentication, RLS and payouts.
5. **Flutterwave or Paystack.** Changing is a project, not a setting, because vendor payouts are
   built on Flutterwave.
