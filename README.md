# Ventori

**AI operations agent for independent specialty retail — inventory intelligence, demand forecasting, and autonomous purchase order generation for the businesses that can't afford a COO.**

---

## The Problem

The United States has approximately 1.2 million independent specialty retailers — lighting showrooms, furniture stores, hardware co-ops, home décor boutiques — collectively holding an estimated **$1.2 trillion in tied-up inventory capital**. The median operator runs on spreadsheets, tribal knowledge, and gut instinct. There is no real-time demand signal. There is no automated reorder trigger. There is no dead stock identification. Purchase decisions are made once a month by an owner who is simultaneously managing staff, customers, vendors, and cash flow.

The result is predictable: chronic overstock on slow movers, stockouts on high-velocity SKUs, missed vendor partnership minimums, and working capital trapped in product that hasn't moved in 180 days. A real COO would fix this. A real COO costs $150,000–$250,000 per year. Independent specialty retailers cannot afford one.

The software alternatives — Lightspeed, Square for Retail, generic inventory SaaS — are data dashboards. They show what happened. They do not tell the owner what to do next, and they do not do it for them.

---

## The Solution

Ventori is an AI operations agent, not a dashboard.

It ingests messy QuickBooks exports (PDF, Excel, CSV), normalizes heterogeneous line-item data across invoice formats, builds per-SKU demand forecasts from sales velocity and order history, identifies dead stock and overstock positions, drafts purchase orders with recommended quantities and supplier selection rationale, and executes them on owner approval — one tap, no reconciliation.

The core architectural principle: **Claude is an interface, not an oracle.** The LLM handles two narrow jobs — parsing unstructured input into typed schema, and translating deterministic numeric outputs into plain-English COO briefings. All inventory math, reorder logic, and demand classification runs in deterministic TypeScript. Same input always produces the same recommendation. This is non-negotiable for owner trust.

---

## Technical Architecture

### Agent Loop

```
QuickBooks Export (PDF / Excel / CSV)
        ↓
[ Ingestion + Normalization Layer ]
  - pdfjs-dist text extraction
  - papaparse CSV / xlsx Excel parsing
  - Two-pass Claude normalization:
      Pass 1: row-level extraction → typed schema with confidence enum
      Pass 2: deterministic dedup, void/return pairing, SKU consolidation
        ↓
[ Canonical Data Store ]
  - Supabase Postgres (RLS-scoped per store)
  - Tables: products, sales_records, inventory_snapshots,
            purchase_orders, purchase_order_items, vendors
  - Schema: store_id on every table, deny-by-default RLS
        ↓
[ Deterministic Inventory Engine ]
  - ABC/XYZ segmentation (revenue-weighted ABC, CV thresholds XYZ)
  - Demand classification: smooth / erratic / intermittent / lumpy
  - Reorder point: ROP = (avg_daily_sales × lead_time) + safety_stock
  - Safety stock: (max_daily × max_lead) − (avg_daily × avg_lead)
  - Dead stock: zero sales in 90–180d window, reorder-eligible SKUs only
  - Sell-through rate: units_sold / units_recommended per SKU
  - Cost change detection: >5% unit price delta vs prior PO line
        ↓
[ Claude PO Generation — temperature: 0 ]
  - System: Ventori AI COO identity, banned vague phrases,
            exact SKU names + numbers required in every field
  - User message: pre-computed SKU rollups (units sold, tx count,
                  date range, avg/tx, inferred category from QB headers)
  - Response: PoResponse { items[], summary, generated_at }
  - Reasoning field format: "[SKU]: X units across Y transactions
    over [range]. Avg Z/order. [Recommendation rationale]. [Risk flags]."
        ↓
[ Owner Review — human in the loop ]
  - Draft PO surfaced in UI with per-line reasoning
  - Approve / modify quantity / reject per line
  - On approve: writes to purchase_orders + purchase_order_items
        ↓
[ Intelligence Layer — regenerates on each cycle ]
  - Morning briefing: daily Claude COO note, cached by storeId + date
  - Analytics summary: streaming SSE, 5 insight lines,
                       named SKUs + exact numbers, temperature: 0
  - Dashboard alerts: deterministic queries → severity-ranked cards
```

### Data Ingestion Pipeline

Ventori handles three input formats from QuickBooks Desktop and QuickBooks Online:

**PDF** (`pdfjs-dist`): Full text extraction from Sales by Item Detail reports. Scans for QuickBooks section headers (`Inventory`, `Parts`, `Service`, `Other Charges`) to classify items before sending to Claude. Capped at 30,000 characters before truncation.

**Excel** (`xlsx`): Workbook parsing with header detection. Handles merged cells, presentation-grade formatting, and mid-sheet subtotal rows common in QBO exports. Scientific notation coercion on long SKU identifiers is caught and reversed.

**CSV** (`papaparse`): Direct tabular parse with column scoring. Normalized header matching for quantity (`qty`, `quantity sold`, `units`), price (`sales_price`, `unit price`), SKU (`item`, `sku`, `product`), and date columns. Scored against known QuickBooks column naming patterns.

Pre-computation before Claude call:

- Per-SKU aggregates: total units, distinct transaction count, date range, avg units/transaction
- Category inference from QB section headers via `scanCategoryBlocks`
- Pattern flags for raw materials (`crystal`, `pins`, `S&H`, `light bulb`)
- Unit price extraction for cost change detection (quantity-weighted average per SKU)

### Forecasting and Inventory Math

All numeric decisions are deterministic TypeScript — no LLM involvement:

```typescript
// Reorder Point
ROP = (avgDailySales * leadTimeDays) + safetyStock

// Safety Stock
safetyStock = (maxDailySales * maxLeadTime) - (avgDailySales * avgLeadTime)

// Sell-Through Rate
sellThrough = unitsSold / unitsRecommended  // clamped 0–100%, null if no sales data

// Dead Stock Flag
isDeadStock = (orderCount === 1) ||
              (daysSinceLastOrder > 90 && isReorderEligible(category))

// Cost Change Detection
priceChangePct = ((newPrice - prevPrice) / prevPrice) * 100
flagged = Math.abs(priceChangePct) > 5
```

ABC segmentation uses revenue (not units) with standard 80/15/5 cutoffs. XYZ uses coefficient of variation with thresholds CV < 0.5 (X), 0.5–1.0 (Y), >1.0 (Z). The (ABC, XYZ) matrix maps to service level targets: A-class at 95–98%, B at 90%, C at 80–85%.

### SKU Classification System

Products are classified into five categories that control reorder eligibility:

```sql
ALTER TABLE products ADD COLUMN category text NOT NULL DEFAULT 'finished_good'
CHECK (category IN ('finished_good', 'raw_material', 'part', 'third_party', 'other'));
```

Raw materials and `other` category items are excluded from reorder recommendations, top mover calculations, dead stock flagging, and AI summary context. Classification is auto-detected from QuickBooks section headers on upload and manually overridable per SKU in the inventory UI.

### PO Generation — Claude Integration

```typescript
const response = await fetch("https://api.anthropic.com/v1/messages", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    model: "claude-sonnet-4-20250514",
    max_tokens: 4096,
    temperature: 0,  // determinism: same data → same recommendations
    system: SYSTEM_PROMPT,  // Ventori AI COO identity + strict output rules
    messages: [{ role: "user", content: enrichedUserMessage }]
  })
})
```

`enrichedUserMessage` contains pre-computed SKU rollups in structured markdown before the raw sales rows. This grounds Claude's numeric outputs in deterministic aggregates rather than allowing it to re-compute from raw data — a known failure mode for LLM-generated inventory recommendations.

### Cost Change Detection

Server-side price comparison runs after Claude responds, before returning to client:

1. Load `unit_price` history from `purchase_order_items` joined to `purchase_orders` for this store, filtered to prior POs only
2. Extract new unit prices from uploaded tabular data via scored column detection
3. For each SKU: compare new price vs latest historical price
4. Flag if `|Δ| > 5%` — persisted on `purchase_order_items.unit_price` (migration 005)
5. Dashboard alert surfaces count of flagged SKUs with direct link to review

### Analytics Intelligence

The analytics page runs deterministic queries for all metrics — no AI:

- **Sell-through rate**: `JOIN sales_records ON product_id`, `SUM(quantity_sold) / SUM(recommended_quantity)`
- **Category breakdown**: SKU prefix bucketing (1089-, 1800-, 2800-, 8000-, SP-, FR-), share of total units, plain-English threshold labels
- **Dead stock risk**: reorder-eligible products with single-order history or 90+ day staleness
- **Top movers**: `GROUP BY product_id ORDER BY SUM(recommended_quantity) DESC LIMIT 3`

AI summary streams via SSE from a separate route (`/api/generate-analytics-summary`) at `temperature: 0`. Five insight lines, each required to name an actual SKU and cite exact numbers. Cached in localStorage by `storeId + YYYY-MM-DD`.

### Morning Briefing

Daily Claude COO briefing cached per store per day:

```typescript
// Cache key: ventori_morning_briefing_${storeId}_${localDateString}
// Regenerates: on new day OR after successful upload (cache invalidated in catalog-upload.tsx)
// Fails silently: API errors render nothing, no broken state
```

Briefing data payload: top 3 movers with sell-through context, draft PO count, latest PO date, store name, order count (for thin-data detection). Claude identifies as Ventori AI COO, not analyst.

---

## Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 App Router, TypeScript strict |
| Styling | Tailwind CSS, shadcn/ui, Framer Motion |
| Database | Supabase Postgres + pgvector, Row-Level Security |
| Auth | Clerk (JWT template → Supabase RLS context) |
| AI | Anthropic Claude claude-sonnet-4-20250514 |
| File Parsing | pdfjs-dist (PDF), xlsx (Excel), papaparse (CSV) |
| Package Manager | pnpm |
| Hosting | Vercel (frontend), Supabase managed Postgres |

**Design system:** Inter 400/500, 6-step type scale (12–24px), 8px component radius, 12px card radius, accent `#2D5A3D` (forest green, invariant across light/dark), no gradients, no glow effects. Full dark mode.

**Multi-tenancy:** Shared Postgres with `store_id` on every table. Clerk JWT verified server-side via `createClerkClient()`, never `createClient()` for authenticated queries. RLS policies deny by default — no row returned without matching `clerk_user_id` on the `stores` table.

---

## Key Technical Decisions

**Why temperature: 0 everywhere.** LLM non-determinism at the recommendation layer destroys owner trust. The same QuickBooks export must produce the same purchase order every time. Temperature 0 does not guarantee byte-for-byte determinism on hosted APIs (floating-point GPU parallelism, MoE routing), but combined with pre-computed structured inputs it produces stable outputs in practice.

**Why two-pass normalization.** QuickBooks exports are presentation-grade documents, not data files. Merged cells, subtotal rows, mid-sheet section headers, scientific notation coercion on SKU identifiers, locale-dependent date formatting — a single-pass parser fails on real-world input. Pass 1 extracts; Pass 2 validates across rows. The LLM only sees Pass 1; deterministic code handles Pass 2.

**Why deterministic math, not LLM math.** LLMs miscalculate. A model that confidently recommends 47 units when the math says 23 will get caught once and never trusted again. Every numeric output in Ventori — reorder points, safety stock, sell-through rates, price change percentages — is computed in TypeScript and handed to Claude as context, not computed by Claude.

**Why SKU classification matters.** Raw material contamination is a real failure mode. A lighting store's bulk crystal bead order (792 units, $2.20/unit) looks like a top mover in naive aggregation. Without category classification, the AI recommends reordering 500 units of crystal beads. With it, that SKU is flagged, excluded from reorder logic, and surfaced separately for owner review.

---

## Data Model (abbreviated)

```sql
stores           — id, clerk_user_id, name, industry, settings...
products         — id, store_id, sku, name, unit, category, created_at
inventory_snapshots — id, store_id, product_id, quantity_on_hand, snapshot_date
sales_records    — id, store_id, product_id, quantity_sold, sale_date
purchase_orders  — id, store_id, status, generated_at, approved_at, notes
purchase_order_items — id, purchase_order_id, product_id, recommended_quantity,
                       approved_quantity, reasoning, unit_price, created_at
vendors          — id, store_id, name, contact_*, lead_time_days, minimum_order_value
```

RLS migrations: `001_initial_schema`, `002_store_settings`, `003_settings_expansion`, `004_product_classification`, `005_po_item_price`.

---

## Pilot

Built for and validated with **J&P Crystal Lighting, Inc.** — a family-owned specialty lighting showroom in New York operating since the 1990s, carrying 3,000+ SKUs across crystal chandelier, flush mount, and wall sconce categories from vendors including Hinkley, Quoizel, Kichler, Minka Aire, and Modern Forms.
