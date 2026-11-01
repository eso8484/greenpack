# GreenPack Fresh (Foodstuff Shop-and-Deliver)
## Comprehensive Technical Architecture & End-to-End Implementation Flow

**Prepared for:** Mr. Paul  
**Platform:** GreenPack (Green Pack Delight)  
**Location Focus:** Abuja, FCT, Nigeria (Wuse, Maitama, Jabi, Utako, Garki, Gwarinpa)  
**Date:** 25 October 2026  
**Status:** Implementation Blueprint & Architecture Specification  

---

## Executive Summary for Mr. Paul

This document specifies the technical architecture, user navigation journeys, communication protocols, and operational workflows for the **GreenPack Foodstuff Shop-and-Deliver** service (internally designated **GreenPack Fresh**).

Unlike conventional e-commerce stores with static, marked-up inventory, GreenPack Fresh operates on an **honest personal shopper + doorstep courier model**:
1. Customers order either curated market baskets (Family, Soup, Student, Festive) or submit a custom market list.
2. An upfront price estimate is calculated based on transparent formulas: **Real Cost of Goods + Tiered Shopping Fee + Distance Delivery Fee + Flat Service Fee + Extras**.
3. A vetted GreenPack Market Shopper / Courier visits major Abuja markets (Wuse Market, Utako Market, Garki Market), purchases fresh produce, and uploads photo evidence of the official paper receipt and packed items.
4. The customer tracks progress in real time with automated SMS and WhatsApp updates.
5. Upon delivery, any price difference between the estimate and the verified market receipt is reconciled immediately (credited or refunded).

---

## 1. System Topology & Architecture Arrangement

GreenPack's multi-host setup provides complete separation of concerns with shared database and storage backends:

```
                                  ┌─────────────────────────────────────────┐
                                  │           DNS / Vercel Edge             │
                                  └────────────────────┬────────────────────┘
                                                       │
         ┌──────────────────────────────┬──────────────┴────────────────┬──────────────────────────────┐
         ▼                              ▼                               ▼                              ▼
┌──────────────────┐          ┌───────────────────┐           ┌───────────────────┐          ┌───────────────────┐
│ Customer Portal  │          │   Courier Hub     │           │   Admin Console   │          │  Vendor Center    │
│ greenpackdelight │          │ courier.greenpack │           │ admin.greenpack   │          │ vendor.greenpack  │
│      .com        │          │    delight.com    │           │    delight.com    │          │    delight.com    │
└────────┬─────────┘          └─────────┬─────────┘           └─────────┬─────────┘          └───────────────────┘
         │                              │                               │
         │ • Browse Baskets             │ • View Market Jobs            │ • Live Order Queue
         │ • Custom List Builder        │ • Interactive Checklist       │ • Receipt Audit
         │ • Fee Calculator             │ • Receipt & Item Photo Upload │ • Rider Payouts
         │ • Live Photo Tracking        │ • Delivery Navigation         │ • Abuja Analytics
         │                              │                               │
         └──────────────────────────────┼───────────────────────────────┘
                                        │
                                        ▼
                   ┌─────────────────────────────────────────┐
                   │        Backend Services & Data          │
                   ├─────────────────────────────────────────┤
                   │ • Supabase PostgreSQL (Orders & Baskets)│
                   │ • Supabase Storage (Receipt & Produce)  │
                   │ • Termii API (Nigerian SMS Engine)      │
                   │ • WhatsApp Business API / Webhooks      │
                   │ • Flutterwave (Payment & Split Payouts) │
                   └─────────────────────────────────────────┘
```

---

## 2. Customer Journey & Website Navigation Flow

### 2.1 Entry Points on the Storefront (`greenpackdelight.com`)
1. **Homepage Hero Action Banner:**
   - Prominent badge: *"Abuja Market Shopper — Fresh Foodstuff from Wuse & Utako Markets to Your Door."*
   - Two quick CTAs: `[Choose a Basket]` and `[Send a Shopping List]`.
2. **Category Rail Integration:**
   - A dedicated top-level category item: **"Fresh Foodstuff & Market Run"** leading directly to `/foodstuff`.
3. **Dedicated Sub-Hub Route (`/foodstuff`):**
   - Clean, mobile-first interface designed for busy professionals, working mothers, and estate residents.

### 2.2 The Two Ordering Modes

#### Mode A: Curated Ready-Made Baskets
Pre-configured for convenience so customers can order with two taps:
- **Family Basket (Weekly Essentials):**
  - Standard items: Rice (50kg or 25kg bag/mudu), Beans (white or brown), Groundnut/Palm oil, Fresh tomatoes, Pepper (rodo), Tatashe, Onions, Beef or Whole Chicken.
- **Soup Basket (Traditional Nigerian Soups):**
  - Choice of base: Egusi, Ogbono, Afang, Bitterleaf, Vegetable/Efo Riro.
  - Included proteins: Goat meat, Stockfish, Dry fish, Cow leg, Crayfish, Seasonings, Ugu/Waterleaf.
- **Student / Single Basket:**
  - Compact, budget-friendly quantities (potatoes, eggs, noodles, small tomatoes, pepper, seasoning).
- **Festive / Bulk Catering Basket:**
  - Designed for events, holidays (Christmas, Eid), and restaurants/caterers.

*Customisation affordance:* The customer can tap "Customise this basket" to swap items (e.g., replace beef with goat meat, or increase tomato mudus).

#### Mode B: Custom Market Shopping List Builder
A flexible interactive form for custom orders:
- **Item Row:**
  - `Item Name` (autocomplete suggestions for Nigerian foodstuff: Yam tubers, Plantain bunch, Garri, Semovita, Snails, Titus fish, Titus ice, Titus smoked).
  - `Quantity & Unit` (Dropdown: *Mudu, Paint Bucket, Bag, Tubers, Kilos, Basket, Pieces*).
  - `Special Notes` (e.g., *"Select ripe but firm plantains"*, *"Cut meat into medium pieces for stew"*, *"Derica of red crayfish"*).
- `[+ Add Another Item]` button.

### 2.3 Transparent Pricing Calculator (Live Breakdown)
As items and delivery location are entered, a real-time summary card displays the exact breakdown:

| Breakdown Component | Example Amount | Calculation Basis |
|---|---|---|
| **Estimated Goods Total** | ₦25,000 | Baseline commodity price estimate |
| **Market Shopping Fee** | ₦2,000 | 8% tier (₦10,001 – ₦30,000) |
| **Delivery Fee** | ₦1,480 | ₦700 base + (5.2 km × ₦150) |
| **Packaging & Service Fee** | ₦300 | Flat administrative/packaging fee |
| **Heavy Item Surcharge** | ₦500 | 1x Bag of Rice (or 25L oil / yam tubers) |
| **TOTAL TO PAY UPFRONT** | **₦29,280** | **Total upfront customer authorization** |

*Customer note displayed clearly:*
> *"You are paying the estimated goods price upfront. Your shopper will upload your official market receipt. If prices are lower at the market today, the difference is refunded immediately."*

### 2.4 Checkout & Upfront Payment
- Delivery address selection with Abuja district auto-detection (e.g., *Maitama, Jabi, Utako, Garki, Gwarinpa, Lokogoma*).
- Preferred delivery window picker: `[11:00 AM – 1:00 PM]`, `[2:00 PM – 4:00 PM]`, `[5:00 PM – 7:00 PM]`.
- Payment handled securely via Flutterwave (Bank Transfer, Card, or USSD).
- Once payment clears, the order is published to the Courier/Shopper network.

---

## 3. Courier & Shopper Hub Workflow (`courier.greenpackdelight.com`)

The courier application provides a specialized **"Market Run Mode"** optimized for mobile phone use inside busy Abuja markets.

```
┌────────────────────────────────────────────────────────┐
│ 1. JOB DISPATCH & ACCEPTANCE                           │
│    • Rider sees: Market name (Wuse) → Customer (Jabi)  │
│    • Transparent Payout: ₦2,400 (Delivery + Shop Cut)  │
│    • Rider taps [Accept Market Job]                    │
└───────────────────────────┬────────────────────────────┘
                            │
                            ▼
┌────────────────────────────────────────────────────────┐
│ 2. IN-MARKET CHECKLIST MODE                            │
│    • [✓] 1 Paint bucket of Tomatoes (firm)             │
│    • [✓] 2 Mudus of White Beans                        │
│    • [ ] 1 Bag of Rice (Royal Stallion)                │
│    • Call Customer button if an item is out of stock   │
└───────────────────────────┬────────────────────────────┘
                            │
                            ▼
┌────────────────────────────────────────────────────────┐
│ 3. MANDATORY VERIFICATION UPLOAD                       │
│    • Camera Snap 1: Official Paper Market Receipt      │
│    • Camera Snap 2: Fresh Items Packed in Clean Bags   │
│    • Input Field: "Actual Total Paid: ₦24,200"         │
│    • System calculates variance: ₦800 refund due       │
└───────────────────────────┬────────────────────────────┘
                            │
                            ▼
┌────────────────────────────────────────────────────────┐
│ 4. DISPATCH & DOORSTEP HANDOVER                        │
│    • Turn-by-turn navigation to customer estate        │
│    • Customer inspection & OTP / Signature handover   │
│    • Instant courier wallet payout settlement          │
└────────────────────────────────────────────────────────┘
```

---

## 4. Multi-Channel Communication Matrix (Termii SMS & WhatsApp)

Customer trust depends on immediate, proactive communication. Every order triggers automated notifications across Termii SMS and WhatsApp:

| Order Stage | Trigger Event | Termii SMS Template | WhatsApp Rich Message Details |
|---|---|---|---|
| **1. Order Received** | Payment confirmed | `GreenPack: Order #GPF-104 confirmed! We are assigning your personal shopper for Wuse Market. Track: {link}` | Includes itemized list, delivery window, and customer support contact. |
| **2. Shopper at Market** | Shopper arrives at market | `GreenPack: Shopper {RiderName} has arrived at Wuse Market and is picking your fresh items now.` | Live status indicator updates on tracking web page. |
| **3. Shopping Done & Verified** | Photos & actual total uploaded | `GreenPack: Shopping done! Official receipt (₦{ActualCost}) & item photos uploaded. Rider is departing. View: {link}` | Photo gallery of produce + clear photo of market paper receipt sent to customer. |
| **4. Arrival Alert** | Courier 15 minutes away | `GreenPack: Your rider {RiderName} will arrive at your address in approx. 15 mins. Phone: {RiderPhone}` | Map pin and direct call button. |
| **5. Delivery Complete** | Delivery confirmed | `GreenPack: Delivered! Total verified. Difference of ₦{Refund} credited to your account. Thank you!` | Breakdown of actual spent vs estimated, with final electronic receipt. |
| **6. Next-Day Check** | +24 hours post-delivery | `GreenPack: Hi {Name}, hope your foodstuff was fresh and delicious! Need anything fixed? Reply to let us know.` | Quick feedback survey (1-tap star rating) and reorder incentive (₦500 off next order). |

---

## 5. Financial & Price Variance Reconciliation Engine

Because commodity food prices in Nigerian markets fluctuate daily, the platform handles variances systematically:

```
                  Upfront Customer Payment (Estimated Goods + Fees)
                                        │
                                        ▼
                  Shopper Purchases Goods & Enters Actual Cost
                                        │
                 ┌──────────────────────┴──────────────────────┐
                 ▼                                             ▼
       Actual Cost < Estimate                        Actual Cost > Estimate
    (e.g., Paid ₦23,500 vs ₦25,000)               (e.g., Paid ₦26,000 vs ₦25,000)
                 │                                             │
                 ▼                                             ▼
    Automatic Refund Engine                       Variance Threshold Logic
 • ₦1,500 automatically credited to            • If variance ≤ ₦1,000:
   customer wallet or card.                      Covered from reserve, customer
 • Customer receives SMS:                        charged difference on delivery.
   "You spent less! ₦1,500 refunded."          • If variance > ₦1,000:
                                                 Shopper calls customer to approve
                                                 substitution or price difference
                                                 before purchase.
```

### Fee Distribution Split
Using an example of a **₦25,000 market basket** with **5 km delivery**:
- **Customer Pays Total:** ₦28,750 (Goods: ₦25,000 + Shopping: ₦2,000 + Delivery: ₦1,450 + Service: ₦300).
- **Courier / Shopper Earnings:** ₦1,900
  - Base Delivery Pay: ₦500 + (5 km × ₦100) = ₦1,000
  - Shopper Cut (45% of shopping fee): ₦900
- **GreenPack Net Platform Profit:** ₦1,850
  - Platform Delivery Margin: ₦450
  - Platform Shopping Margin: ₦1,100
  - Service/Packaging Margin: ₦300

---

## 6. Admin Control & Operations (`admin.greenpackdelight.com`)

The GreenPack Admin Console gains a dedicated **Foodstuff Operations Console**:

1. **Live Market Queue:**
   - Real-time dashboard showing all active market runs in Abuja.
   - Filter by market: *Wuse Market, Utako Market, Garki Market*.
   - Filter by status: *Awaiting Shopper, Shopping in Progress, Receipts Uploaded, In Transit, Delivered*.
2. **Receipt Audit Panel:**
   - Side-by-side verification: View uploaded receipt photo vs entered naira amount.
   - Quick one-click approval or discrepancy flag.
3. **Courier Settlement Ledger:**
   - Automated calculation of daily courier payouts.
   - Settlement via batch bank transfer.
4. **Abuja Regional Heatmap & Analytics:**
   - Tracks highest-demand residential estates (e.g., Gwarinpa vs Maitama vs Lokogoma).
   - Monitors average delivery times, repeat customer rates, and gross profit margins.

---

## 7. Complete End-to-End State Machine

```mermaid
stateDiagram-v2
    [*] --> OrderPlaced: Customer Selects Basket / Submits List & Pays
    OrderPlaced --> ShopperAssigned: Job Broadcasted to Abuja Courier Hub
    ShopperAssigned --> InMarket: Shopper Arrives at Market (SMS 1 Sent)
    InMarket --> ProducePurchased: Items Checked Off in App
    ProducePurchased --> PhotosUploaded: Receipt Photo & Goods Photos Uploaded
    PhotosUploaded --> PriceReconciled: Actual Cost Calculated vs Estimate
    PriceReconciled --> OutForDelivery: Rider Dispatched to Customer Estate (SMS 2 Sent)
    OutForDelivery --> ArrivalAlert: Courier within 15 mins (SMS 3 Sent)
    ArrivalAlert --> Delivered: Goods Handed Over & Inspected
    Delivered --> AccountSettled: Rider Paid & Variance Refunded (SMS 4 Sent)
    AccountSettled --> RetentionFollowUp: 24h Satisfaction Check (SMS 5 Sent)
    RetentionFollowUp --> [*]
```

---

## 8. Rollout Plan & Milestones for Mr. Paul

| Phase | Duration | Scope & Objectives | Key Deliverables |
|---|---|---|---|
| **Phase 1: Foundation & Engine** | Week 1–2 | • Database schemas (`foodstuff_baskets`, `foodstuff_orders`).<br>• Core pricing calculator & fee logic.<br>• Storage bucket configuration for receipts. | • Working pricing module.<br>• Database migrations applied. |
| **Phase 2: Customer Experience** | Week 2–3 | • `/foodstuff` sub-hub page on `greenpackdelight.com`.<br>• Basket selector (Family, Soup, Student).<br>• Custom list builder with Nigerian units.<br>• Live price calculator & checkout. | • Complete storefront ordering interface. |
| **Phase 3: Courier Market App** | Week 3–4 | • Courier Hub market checklist interface.<br>• Camera upload for receipt & produce photos.<br>• Actual cost entry & difference calculator. | • Operational courier app with photo proof engine. |
| **Phase 4: Notifications & Admin** | Week 4–5 | • Termii SMS & WhatsApp trigger templates.<br>• Live tracking page with receipt viewer.<br>• Admin audit & dispute console. | • Automated customer messaging.<br>• Admin order & receipt review dashboard. |
| **Phase 5: Abuja Soft Launch** | Week 5–6 | • 10–15 test orders in Wuse 2 / Maitama / Jabi.<br>• End-to-end receipt audit and refund testing.<br>• Public rollout in Abuja estate groups. | • Commercial launch in Abuja. |

---

## Conclusion & Sign-Off

This blueprint provides Mr. Paul with a complete, transparent, and defensible operational model. By combining **fair, fixed-margin pricing**, **mandatory receipt photo verification**, and **automated multi-channel communication**, GreenPack Fresh solves the fundamental problem in online foodstuff shopping: **trust**.

Upon approval from Mr. Paul, implementation will commence following the phased milestones above.
