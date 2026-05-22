import type { CategoryBreakdownRow } from "@/lib/analytics/analytics-types";

function narrativeLine(row: CategoryBreakdownRow): string {
  if (row.narrative === "dominates") return "Dominates your orders";
  if (row.narrative === "steady") return "Steady contributor";
  return "Minor category";
}

function sellThroughLabel(row: CategoryBreakdownRow): string {
  if (row.sellThroughPercent === null) return "—";
  return `${Math.round(row.sellThroughPercent)}%`;
}

export function AnalyticsCategoryBreakdown(props: {
  rows: CategoryBreakdownRow[];
  grandTotalUnits: number;
}) {
  if (props.rows.length === 0) return null;

  return (
    <div className="space-y-4">
      <h3 className="text-[13px] font-medium uppercase tracking-[0.06em] text-[#9E9B92]">
        Category breakdown
      </h3>
      <div className="space-y-5 rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] px-6 py-6 shadow-card dark:border-[#333331] dark:bg-[#262624] dark:shadow-none">
        {props.rows.map((row) => {
          const widthPct =
            props.grandTotalUnits > 0
              ? `${Math.min(100, (row.totalUnitsRecommended / props.grandTotalUnits) * 100).toFixed(1)}%`
              : "0%";
          return (
            <div key={row.bucketId} className="space-y-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-[14px] font-medium text-[#1A1915] dark:text-[#F1EFE8]">
                  {row.displayName}
                </p>
                <p className="text-[12px] tabular-nums text-[#6B6960] dark:text-[#9E9B92]">
                  {row.skuCount} SKUs · {row.totalUnitsRecommended} units ·{" "}
                  {sellThroughLabel(row)} sell-through
                </p>
              </div>
              <div
                className="h-2 w-full overflow-hidden rounded-full bg-[#EBF2ED] dark:bg-[#1F3527]"
                role="presentation"
                aria-hidden
              >
                <div
                  className="h-full rounded-full bg-[#2D5A3D] transition-[width] duration-300 ease-out"
                  style={{ width: widthPct }}
                />
              </div>
              <p className="text-[13px] leading-[1.45] text-[#6B6960] dark:text-[#9E9B92]">
                {narrativeLine(row)}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
