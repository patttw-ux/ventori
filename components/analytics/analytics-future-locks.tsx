import { LockedAnalyticsSection } from "@/components/analytics/locked-analytics-section";

export function AnalyticsFutureLocks() {
  return (
    <div className="space-y-12">
      <LockedAnalyticsSection
        title="Gross Margin Return on Investment"
        description="See which SKUs generate the most profit per dollar of inventory invested. Requires cost-per-unit data."
        badgeLabel="Add product cost data to unlock"
      >
        <div className="grid gap-3 sm:grid-cols-3">
          {["SKU margin rank", "Inventory carry cost", "GMROI by vendor"].map(
            (line) => (
              <div
                key={line}
                className="rounded-[10px] border border-[#E5E3DC] bg-[#FAFAF8] px-4 py-3 text-[12px] leading-[1.45] text-[#6B6960] dark:border-[#333331] dark:bg-[#1C1C1A] dark:text-[#9E9B92]"
              >
                {line}
              </div>
            ),
          )}
        </div>
      </LockedAnalyticsSection>

      <LockedAnalyticsSection
        title="Sell-Through Rate Over Time"
        description="Track how quickly each SKU sells after ordering — week by week, month by month."
        badgeLabel="Requires 90+ days of sales history"
      >
        <div className="h-24 rounded-[8px] border border-[#E5E3DC] bg-[#FAFAF8] dark:border-[#333331] dark:bg-[#1C1C1A]" />
      </LockedAnalyticsSection>

      <LockedAnalyticsSection
        title="Vendor Price Change Alerts"
        description="Automatically flag when a vendor raises prices between orders. Inspired by how Vori tracks 577,000 supplier cost changes."
        badgeLabel="Requires cost data in purchase orders"
      >
        <ul className="space-y-2 text-[13px] text-[#6B6960] dark:text-[#9E9B92]">
          <li>Last price vs current quote</li>
          <li>Delta % by SKU</li>
        </ul>
      </LockedAnalyticsSection>

      <LockedAnalyticsSection
        title="How You Compare"
        description="See how your sell-through rates, inventory turns, and reorder patterns compare to similar specialty lighting stores."
        badgeLabel="Available when Ventori has 10+ stores in your vertical"
      >
        <div className="flex flex-wrap gap-2">
          {["Sell-through index", "Turns benchmark", "Reorder cadence"].map(
            (label) => (
              <span
                key={label}
                className="rounded-full border border-[#E5E3DC] bg-[#F7F6F3] px-3 py-1.5 text-[12px] text-[#6B6960] dark:border-[#333331] dark:bg-[#1C1C1A] dark:text-[#9E9B92]"
              >
                {label}
              </span>
            ),
          )}
        </div>
      </LockedAnalyticsSection>
    </div>
  );
}
