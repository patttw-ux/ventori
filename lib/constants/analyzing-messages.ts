/** Shared rotating copy for long-running analysis UI (upload, analytics summary). */
export const ANALYZING_MESSAGES = [
  "Reading your sales report...",
  "Identifying your product catalog...",
  "Calculating monthly sales velocity per SKU...",
  "Ranking items by revenue contribution...",
  "Flagging high-turnover products...",
  "Checking for slow-moving inventory...",
  "Estimating reorder quantities...",
  "Factoring in sales trends...",
  "Prioritizing by margin and volume...",
  "Reviewing seasonal patterns...",
  "Cross-referencing top SKUs...",
  "Drafting purchase order line items...",
  "Writing reasoning for each item...",
  "Formatting your recommendations...",
  "Final review before handoff...",
] as const;

export const MESSAGE_INTERVAL_MS = 2500;
