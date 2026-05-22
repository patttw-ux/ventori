import type { ProductCategory } from "@/lib/products/category";

export type IntelligenceAction = "reorder_soon" | "healthy" | "review";

export type ItemRankingRow = {
  rank: number;
  productId: string;
  sku: string;
  productName: string;
  totalRecommendedQty: number;
  timesInPo: number;
  reasoning: string | null;
  status: "high" | "medium" | "watch";
  productCategory: ProductCategory;
  unitsSold: number;
  sellThroughPercent: number | null;
  lastOrderedAtIso: string;
  avgUnitsPerOrder: number;
  deadStockStale90: boolean;
  deadStockRisk: boolean;
  intelligenceAction: IntelligenceAction;
};

export type CategoryBreakdownRow = {
  bucketId: string;
  displayName: string;
  skuCount: number;
  totalUnitsRecommended: number;
  unitsSoldInBucket: number;
  sellThroughPercent: number | null;
  shareOfTotalUnits: number;
  narrative: "dominates" | "steady" | "minor";
};

export type TopMoverSellThrough = {
  sku: string;
  name: string;
  units_recommended: number;
  units_sold: number;
  sell_through_rate: number;
  order_count: number;
};
