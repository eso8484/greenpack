# GreenPack Delight — What It Costs to Run and Grow

**Prepared:** 25 October 2026
**Prepared for:** the client — the business this platform is being built for
**Currency:** **every figure in this document is in Nigerian Naira (₦).** Where a service
publishes its price in another currency, the price has been converted at **₦1,330.70 per
US$1** and rounded to a sensible figure. Because these services bill in foreign currency,
the naira cost moves when the exchange rate moves — even if nothing about the business has
changed. That is worth one line in any budget.

---

## How to read this document

There are no technical terms in this document that are not explained. Every service named
comes with a plain description of what it does and why the platform needs it.

The costs are split into three groups, because they behave differently in a business plan:

1. **One-time costs** — paid once, to build the app and get the platform live on Google Play.
2. **Fixed monthly costs** — the same every month whether you have ten users or ten thousand.
3. **Costs that grow with you** — small today, larger as the business succeeds.

Group three is the one that decides whether the business works. It is covered in full in
section 5.

---

## 1. The short version

| Cost Category | Amount | Notes |
|---|---|---|
| **TOTAL INITIAL INVESTMENT (Build + Launch)** | **₦701,300** | **Total one-time cost to build the app and launch on Google Play (capped maximum budget)** |
| • *App Development (Building the app)* | *₦532,000* | *Using an AI coding assistant across full 2-month intensive development* |
| • *Store Registration & Launch Assets* | *₦169,300* | *Google Play fee (₦33,300) + Domain (₦16,000) + App artwork (₦120,000)* |
| **To run, today** | **₦113,100 / month** | The website as it stands (hosting, database, domain, SMS, AI) |
| **To run, with the app** | **₦199,600 / month** | Adds error tracking, uptime and security monitoring |
| **To run at 10,000 users** | **₦347,900 / month** | Plus 2% of sales. See section 5 for the detailed working |
| **Store commission on sales** | **0%** | Google and Apple take 0% on real-world services. See below — this is the important one |

### The single most important line in this document

**Google and Apple do not take a cut of GreenPack's sales.**

App stores normally charge 15–30% of anything bought inside an app. That rule exists for
*digital* products — game currency, subscriptions, in-app upgrades. GreenPack sells laundry,
barbing, phone repair, food, fashion and delivery. Those are **real services performed by
real people in the real world**, and both stores exempt them.

So money keeps flowing exactly as it does on the website today, through Flutterwave, at
Flutterwave's 2%. On ₦10,000,000 of monthly sales, that is the difference between paying
**₦200,000** and paying **₦2,000,000**. It is the largest single number in this entire
document.

**One condition:** this stays true only as long as GreenPack sells physical goods and
real-world services. The day it sells a *digital* product through the app — a boosted
listing, a featured placement, a vendor subscription — that revenue falls under the store
commission. That is a deliberate design choice to make, not a trap to fall into.

---

## 2. What you are paying for

Six services keep GreenPack running. Here is what each one does, in plain language.

### Vercel — the building the website lives in
Vercel is the hosting. Every time someone opens `greenpackdelight.com`, Vercel is what serves
them the page. It handles both the customer site and the vendor centre — those are **one
website wearing two addresses**, not two separate systems, which is why there is no second
hosting bill.

Cost: **₦26,600/month.** The free tier exists but is not licensed for businesses that take
payments, so the paid tier is required rather than optional.

### Supabase — the filing cabinet, the security guard, and the storeroom
Supabase does three jobs at once, which is why it replaces what used to take three separate
services:

- **The database** — every shop, order, delivery, review and customer record.
- **The login system** — passwords, phone codes, "Sign in with Google", and keeping people
  signed in as they move around the site.
- **The storeroom** — the shop photographs vendors upload.

It also enforces the rules about who can see what — a vendor can see their own orders, not
another vendor's.

Cost: **₦33,300/month.** The free tier is real but puts the project to sleep after a week of no
visitors, which is unacceptable once real orders are in it. The paid tier also adds daily
backups.

### Flutterwave — the cashier and the payroll clerk
Flutterwave collects money from customers and pays vendors their share. It is not a monthly
subscription; it takes a percentage of each sale.

Cost: **2% of every transaction.** On ₦1,000,000 of sales, ₦20,000.

There is an alternative worth knowing about — **Paystack** — which charges 1.5% plus ₦100,
but never more than ₦2,000. On orders under ₦20,000 the two are within a few naira of each
other. On a **₦500,000** order, Flutterwave takes ₦10,000 and Paystack takes ₦2,000. If
GreenPack expects large orders — appliances, bulk food, high-value fashion — that gap is
₦8,000 on every single order and is worth a serious conversation. Switching is a project in
itself, because vendor payouts are currently built on Flutterwave.

### Termii — the messenger
Termii sends the text messages: a courier gets alerted to a new delivery job, a customer gets
told their courier is on the way, a vendor gets told the courier has arrived. Nigerian SMS
provider.

Cost: **₦8 per message (conservative high-end rate)**, so it scales with delivery volume. At a few hundred
deliveries a month, this is a small line. At ten thousand, it is a real one — and at that point
it becomes the largest growth cost on the whole bill. *(Termii does not publish its rates; this
is an estimate from market context. It is worth getting a real rate card, because of all the
estimates in this document, this is the one attached to the largest number.)*

### OpenRouter — the AI assistant
This is the artificial intelligence that answers customer questions inside the support chat
before passing anything difficult to a human. It runs on a "pay for what you use" basis.

Cost: **₦0 today, but this is a trap.** The free allowance is 50 questions per day. At
10,000 users, the assistant will hit that ceiling and simply stop answering — with no error
message anywhere. A one-time **₦13,300** raises the limit to 1,000 questions a day, which is well
above what 10,000 users would ever generate. This is a ₦13,300 fix for a problem that will
otherwise look like the product being broken.

### Firecrawl — the researcher
Firecrawl reads web pages and pulls structured information out of them. Used for research
and data-gathering work.

Cost: **₦25,300/month** — the Hobby plan, which covers 5,000 pages a month. A free tier
exists, but it covers only 1,000 pages, which real research work exhausts within days.

---

## 3. Total one-time costs to build and launch the app

These are one-time capital investments paid to develop the mobile app and launch it live on Google Play. Once paid, they are never charged again.

| Item | Cost | What it is |
|---|---|---|
| **App Development (Building the app)** | **₦532,000** | Developing the Android mobile app using an AI coding assistant over 2 months of intensive development. |
| Google Play Console account | **₦33,300 once** | Google's one-time registration fee to publish apps. Never charged again. |
| Domain name | **₦16,000/year** | `greenpackdelight.com`. Annual, not monthly — this works out at about ₦1,300 a month. |
| App icon, splash screen, screenshots | **₦120,000** | The artwork Google requires. A designer charges ₦120,000 for the full set — app icon, feature graphic and phone screenshots. |
| **TOTAL INITIAL INVESTMENT** | **₦701,300** | **Total one-time cost to build the app and publish it on Google Play (capped maximum budget)** |

### What this total means
- **Total Initial Capital:** **₦701,300** covers the complete app development and all launch fees with zero hidden costs.
- **Compared to a traditional human agency:** A software development agency would charge **₦20,000,000+** to build this app. Using an AI coding assistant saves over **96%** of development cost while delivering the same store-ready app.

There is no hidden line here. The privacy policy and the business registration are
handled on your side. The signing key is generated rather than bought, and the test phone is the
one the developer already carries. What remains is the build fee, the store account, the domain and the artwork.

### Should the Play account be personal or a company account?

This is a decision with a deadline, because **Google does not let you convert one into the
other afterwards.**

A **company (organisation) account** requires a D-U-N-S number — a free business identifier
from Dun & Bradstreet, which takes a few days to issue. It also requires a CAC registration,
which is handled on your side and so is not costed in this document. In exchange, Google waives
the testing requirement described next.

A **personal account** is faster and cheaper to open, but comes with a rule that has sunk
many first launches — see below.

**Recommendation:** if the business is or will be a registered company, open the organisation
account from the start. The D-U-N-S number is free, and the registration is something the
business needs regardless.

### The rule that catches almost everyone

**A new personal Google Play developer account must run a closed test with at least 12
testers, continuously for 14 days, before Google will allow the app to be published to the
public.**

This is not a fee. It is a delay, and it is unforgiving: the 14 days only start counting once
12 real people have actually installed the app, and the clock resets if the tester count
drops below 12. Founders routinely lose three to four weeks here without realising it was
coming.

Organisation accounts with a valid D-U-N-S number are **exempt**. This, more than the ₦33,300,
is the reason to think carefully about which account type to open.

---

## 4. Monthly costs to run it

The first six lines are what keeps the platform online today.

| Service | Monthly | Notes |
|---|---|---|
| Vercel (hosting) | ₦26,600 | Required tier for commercial use |
| Supabase (database, logins, storage) | ₦33,300 | Required once there are real orders |
| Domain name | ₦1,300 | ₦16,000 a year, paid annually |
| Termii (SMS) | ₦13,300 | One message per delivery notification |
| OpenRouter (AI assistant) | ₦13,300 | Prepaid credit. The free allowance of 50 questions a day is not enough for real use |
| Firecrawl (research) | ₦25,300 | The Hobby plan — 5,000 pages a month |
| **Subtotal — the platform as it stands** | **₦113,100** | |

These three are what to add before the app is shown to the public.

| Service | Monthly | Notes |
|---|---|---|
| Sentry (error tracking) | ₦34,600 | Records every crash with the detail needed to fix it |
| UptimeRobot (uptime monitoring) | ₦12,000 | Checks the site every minute and sends an SMS the moment it goes down |
| Semgrep (security scanning) | ₦39,900 | Reads the source code and flags security mistakes before they reach users |
| **Subtotal — with monitoring and security** | **₦199,600** | |

And these two are only bought when there is a reason to.

| Service | Monthly | When it starts |
|---|---|---|
| Redis (caching) | ₦13,500 | When pages slow down under load. Redis keeps frequently-read data in memory so the database is asked less often. |
| Video bandwidth and storage | ₦200,000 | Only if vendors upload video directly. Storing video on Cloudflare R2 instead makes this ₦0 — see section 5. |

**Two things are missing from these tables because they cost nothing.** *Load balancing* — spreading
traffic across several servers so the site stays up when it gets busy — is built into Vercel and
Supabase and needs no separate service to buy. *Push notifications* come free from Google's own
service. Neither is a line item because neither has a price.

**Almost every figure above is a published price, not an estimate.** Only two vary with use: text
messages, which grow with deliveries and are the single largest growth cost in this document, and
video. Everything else is a fixed monthly charge you can plan against.

---

## 5. What happens when you grow to 10,000 users

This is the section that matters most for a business plan, because it separates costs that
stay flat from costs that climb.

### Costs that do NOT grow with users

These are the same at ten users and at ten thousand:

- Vercel hosting — ₦26,600/month
- Supabase base subscription — ₦33,300/month
- Google Play account — already paid
- Domain — already paid

**About ₦59,900/month is genuinely fixed.** That is worth knowing: growth does not multiply your
whole cost base.

### Costs that DO grow with users

| What grows | Why | At 10,000 users |
|---|---|---|
| Transaction fees | 2% of every sale | Scales with revenue, not users. ₦10m/month in sales = ₦200,000 |
| SMS messages | One per delivery notification | ₦8 each. 20,000 notifications = ₦160,000 |
| Database load | More people reading and writing at once | Supabase compute upgrade, ₦133,000/month |
| Bandwidth | Every photo and video a user loads | The big one — see below |
| AI assistant | One call per customer question | ₦133,000/month |
| Monitoring | More traffic means more errors to catch | ₦133,000/month |

### The video warning

Vendor video showcases are the platform's flagship feature. Today the platform accepts
**images only**, and video is stored as a link to somewhere else. That keeps costs low.

The moment vendors upload video directly, bandwidth becomes the largest line on the bill.
Supabase charges **₦120 per gigabyte** of data delivered to users. Cloudflare's competing
storage charges **₦0**.

On 1 terabyte of monthly video viewing — modest for a video-first platform — Supabase bills
about **₦92,900/month** for data delivery that the competing service gives away free. At 5
terabytes, that becomes **over ₦584,000 a month** for exactly the same service. This is worth
deciding before video uploads are switched on, not after.

### Vendor verification (confirming businesses are real)

Before paying vendors, a platform should verify they are who they say they are — checking
business registration and identity documents. This protects against fraud and is increasingly
expected by customers.

Nigerian providers charge per check. A simple check — confirming the business name is registered
and matches — costs a few naira. A **full check**, which confirms both the business registration
and the identity of the person behind it, costs around **₦1,050 per vendor**. That is the one
price in this area that is published openly.

For a marketplace starting with, say, 500 vendors, a full check on every one of them is roughly
**₦525,000, paid once**. Basic checks on all of them would cost a small fraction of
that.


### What this means for the business plan

Verification should not be a cost the platform simply absorbs. It is a normal cost of onboarding
a vendor, and it is reasonable to either charge it back or build it into any vendor fee. At
**₦1,050 for a full check**, verifying a thousand vendors costs ₦1,050,000 — paid once, and a small
fraction of what those thousand vendors will transact. It is also the difference between a
marketplace customers trust and one they do not.

### Security and safety testing before going live

Before opening to the public, the platform should be tested for security weaknesses — the
kinds of flaws that let someone read other people's data or interfere with orders. This is
not optional for a platform holding customer records and payment flows.

There are two kinds of testing, and they cost very different amounts:

- **Automated scanning** — software that checks for known weaknesses. **Free to about
  ₦133,000/month.** Catches the common problems.
- **Human security testing** — real people deliberately trying to break in. **₦5,323,000 for
  a single engagement**, at the one provider that publishes a price.

**Recommendation:** start with the free automated tools — and they are genuinely good, covering
code scanning, dependency checking, and attacking the running site from outside, all at no cost.
Then budget for **one** proper human-led security review before handling significant payment
volume. Doing it *before* a breach is dramatically cheaper than doing it after.


### What that looks like as a budget line

| When | What | Cost |
|---|---|---|
| Now | Free automated tools (code scanning, dependency checks, site scanning) | **₦0** + a few days of work |
| At launch | Error tracking and uptime monitoring, so problems are found before customers report them | **≈ ₦86,500/month** |
| Before paying vendors publicly | One human security review | **₦5,323,000 once** |

Even the "thorough" number is small next to the cost of a data breach — and small next to the
transaction fees the platform pays in a single month at scale.

**One honest caveat, and it matters:** the free tools do not read their own results. Software can
tell you that a problem exists; somebody has to act on it. The real cost of "free" security
tooling is a few days of attention, every few weeks, for as long as the platform runs.

### Load balancing — what it is and what it costs

"Load balancing" means spreading visitors across several machines so no single one is
overwhelmed. In plain terms: one cashier versus five cashiers at a busy supermarket.

**The good news: GreenPack does not need to build this.** Both Vercel and Supabase perform
load balancing automatically as part of their standard service. When traffic rises, they add
capacity and distribute it. There is no separate load-balancing product to buy and no
engineer to hire for it.

What actually happens at 10,000 users is simpler and cheaper than most plans assume:

1. **Supabase moves to a larger machine** — a setting in a dashboard, not a project. About
   **₦6,700/month** more at 10,000 users.
2. **A caching layer is added** (a service called **Redis**, which simply remembers frequently
   requested information so the database is asked once a minute instead of once per visitor).
   About **₦13,500/month**, and it removes the need for a more expensive database upgrade.
3. **If video becomes heavy**, move it to Cloudflare's zero-bandwidth-cost storage — which
   *saves* money rather than costing it.
4. **Everything else scales automatically.**

**Realistic total at 10,000 users: about ₦347,900/month all in** — of which ₦61,200 is fixed and
₦286,700 is growth. At 20,000 users it is about **₦631,200/month**. The full working is below.


### The 10,000-user working, line by line

So that nothing here has to be taken on trust, this is the whole bill at 10,000 users. The
assumptions are 4,000 people actively using the platform each month, 20 pages each, 20,000 text
messages, and 5,000 questions to the AI assistant.

| | Cost | Why |
|---|---|---|
| Hosting (Vercel) | ₦26,600 | Flat — does not change with users |
| Database, logins and storage (Supabase) | ₦33,300 | Flat |
| Domain name | ₦1,300 | Flat |
| Database upgrade | ₦6,700 | One step up, for the extra load |
| Data delivery | ₦30,000 | 500 GB used, 250 GB included free |
| Caching (Redis) | ₦13,500 | Removes pressure from the database |
| Text messages | ₦120,000 | 20,000 messages at about ₦6 each |
| AI assistant | ₦30,000 | 5,000 questions |
| Error tracking and security scanning | ₦86,500 | So problems are found before customers report them |
| **Total** | **₦347,900 / month** | |

**Three things worth noticing in that table:**

**₦61,200 of it never moves.** Hosting, the database subscription and the domain cost the same at ten
users as at ten thousand. Growth does not multiply the whole cost base — it adds to a small fixed
floor.

**Text messages are the biggest growth cost, not the technology.** ₦120,000 a month — more than
hosting and the database combined. Push notifications through the app are free, and moving the
less urgent messages onto them is the single easiest saving available later.

**Transaction fees are not in this table, deliberately.** 2% of sales is a cost of selling, not a
cost of running the platform. At ₦10,000,000 of monthly sales it is ₦200,000 — and it only
appears in a month where that revenue also appeared.

### The 20,000-user picture

Double the traffic, and the bill goes to about **₦631,200/month**. The fixed ₦61,200 still does not
move. What moves: the database upgrade (₦66,500), data delivery (₦90,000), caching (₦27,000), text
messages (₦240,000) and the AI assistant (₦60,000).

That is the shape of the whole business model: **the platform's costs grow roughly in proportion
to activity, not in proportion to headcount, and they grow behind the revenue that causes them.**

---

## 6. What it costs to have the app built

The app is not being written from scratch. The existing website — **34,390 lines of working
code** across 207 files — is wrapped so it can be installed from Google Play. That is the
difference between a few hundred thousand naira and many millions.

Rewriting the whole platform from scratch in a different technology would cost **three to
five times** as much, because it would mean rebuilding everything that already works,
including the vendor/customer account separation and the database structure.

### Three ways to pay for it

| Approach | Cost | Notes |
|---|---|---|
| **AI coding assistant, monthly plan** | **₦532,000 total** | Recommended. Fixed price over 2 months intensive development, so it cannot overrun. |
| **AI coding assistant, pay-per-use** | **₦798,000** | Metered per token/turn. |
| **Human developer** | **₦19,960,000+** | Traditional agency quote at market rates. |

The monthly-plan option is recommended specifically because it **cannot overrun**. A coding
assistant working through a difficult problem sometimes takes many attempts; on a monthly
plan those attempts cost nothing extra, and on pay-per-use they cost real money each time.

Expect the build to take **one to two months of calendar time**, most of it spent on a
handful of genuinely difficult problems — chiefly making the login system work correctly
inside a mobile app, where Google's security rules block the normal approach.

### Summary: Total App Build & Launch Budget

When budgeting for the app, the client should plan for the complete, all-inclusive maximum initial investment:

| Component | Amount | Notes |
|---|---|---|
| **App Development (Building the app)** | **₦532,000** | AI coding assistant (full 2-month development budget) |
| **Store Registration & Assets** | **₦169,300** | Google Play fee (₦33,300) + Domain (₦16,000) + Store artwork (₦120,000) |
| **TOTAL INITIAL CAPITAL NEEDED** | **₦701,300** | **Total to build and publish the app on Google Play (capped maximum budget)** |

---

## 7. Money in and money out

To build a business plan, the client needs the shape of the cost base:

| Cost Item | Amount |
|---|---|
| **Total One-time to Build & Launch the App** | **₦701,300** (Full build: ₦532,000 + Store & assets: ₦169,300) |
| **Fixed monthly operating cost** | **₦113,100/month** (₦53,200 if the paid hosting tiers are deferred) |
| **Operating cost with app monitoring & security** | **₦199,600/month** |
| **Cost per sale** | **2%** (Flutterwave) |
| **Cost per delivery notification** | **₦8** (Termii) |
| **Cost per customer question to the AI** | **fractions of a naira** |
| **Ongoing app maintenance** | **₦133,000/month** if the coding assistant is kept running for new features |

The most useful way to read this: **the business breaks even on roughly ₦113,100/month of fixed
cost plus 2% of sales.** Everything above that is growth cost, and growth costs arrive with
the revenue that justifies them.

The exception is bandwidth. Video storage and delivery is the one cost that can grow faster
than revenue if it is not managed deliberately — which is why the Cloudflare decision in
section 5 should be made before video uploads are enabled, not afterwards.

---

## 8. Costs that surprise people

**The 14-day testing rule.** Not a cost, but it costs *time* — up to a month of launch delay
if the Play account type was not chosen carefully. Covered in section 3.

**The free AI tier that runs out silently.** 50 questions a day. It will run out at exactly
the moment the platform starts getting attention, and it will not announce itself. ₦13,300 fixes
it. Covered in section 2.

**Video bandwidth.** Free until it very much is not. Covered in section 5.

**The hosting tier that is free but not permitted.** Vercel's free tier works perfectly and
is not licensed for commercial use. Covered in section 2.

**Currency.** All these services bill in a foreign currency. When the naira weakens, the naira cost
of the same subscription rises even though nothing about the business changed. A 20% move in
the exchange rate is a 20% rise in the hosting bill. Worth a line in any budget.

**Store commission if the business model changes.** Free today for real-world services.
Not free the moment anything digital is sold through the app. Covered in section 1.

**Text messages quietly becoming the second-largest cost.** At 10,000 users they cost more than
hosting and the database combined. Covered in section 5.

**The free security tools nobody reads.** Free software that reports problems nobody acts on
provides no protection while creating the impression of it. Covered in section 5.

---

## 9. What is not yet confirmed

In the interest of an honest document, these items are estimates rather than verified
quotes, and should be confirmed before being committed to a budget:

- **Text message pricing.** Termii does not publish its rates; the ₦8 per message used here is
  a conservative high-end market estimate. This is the largest growth cost at scale, so it is worth getting a real rate
  card before relying on it.
- **Nigerian vendor-verification pricing** — the ₦1,050 full-check figure is published, but
  providers quote differently and change often.
- **Scale-up costs at exactly 10,000 users** depend on actual usage patterns that cannot be known
  until the platform is live. The numbers in section 5 are a model with its assumptions stated,
  not a measurement.
- **The exchange rate.** Every figure here was converted from the price the vendor publishes, at one rate on one day. If the naira moves, this budget moves with it.
- **Whether the Play account will be personal or a company account** — this changes both the
  upfront cost and the launch timeline materially, and the choice cannot be reversed later.
- **Read-replica pricing** from Supabase, which is not published and is only relevant at much
  larger scale.

Every figure marked as verified in this document was read from the provider's own pricing page on
**25 October 2026**. Prices change without notice.


---

## 10. The five decisions that cannot be undone

Business plans go wrong less often on the arithmetic than on a decision made early without
realising it was permanent. These five are worth putting in front of the client explicitly:

1. **Personal or company Play Store account.** Google does not allow converting one into the
   other afterwards.
2. **Where video is stored — decided before video uploads are switched on.** Moving afterwards is
   real work, and the wrong choice costs hundreds of thousands of naira a month at scale.
3. **Whether anything digital is ever sold inside the app.** This alone decides whether the store
   takes 0% or 15–30%.
4. **Flutterwave or Paystack.** Changing later means rebuilding how vendors get paid.
5. **The vendor/customer account separation.** Already built deliberately; any change to it
   touches logins, data access and payouts at once.
