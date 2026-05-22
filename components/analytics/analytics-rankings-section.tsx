"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useMemo, useState } from "react";

import {
  reorderWindowFromAvg,
  velocityDisplay,
} from "@/lib/analytics/po-analytics-core";
import type { ItemRankingRow } from "@/lib/analytics/server-data";
import { useCompactTables } from "@/hooks/use-compact-tables";
import { cn } from "@/lib/utils";

import { RankingsControlDropdown } from "./rankings-control-dropdown";

type RankingsSortOption =
  | "qty_desc"
  | "qty_asc"
  | "times_desc"
  | "name_asc"
  | "sell_through_desc"
  | "sell_through_asc";

type IntelligenceFilter =
  | "all"
  | "reorder_soon"
  | "healthy"
  | "review"
  | "dead_stock_risk";

const PRODUCT_NAME_MAX_CHARS = 20;

const SORT_OPTIONS: { value: RankingsSortOption; label: string }[] = [
  { value: "qty_desc", label: "Recommended quantity (high to low)" },
  { value: "qty_asc", label: "Recommended quantity (low to high)" },
  { value: "times_desc", label: "Times reordered (high to low)" },
  { value: "sell_through_desc", label: "Sell-through (high to low)" },
  { value: "sell_through_asc", label: "Sell-through (low to high)" },
  { value: "name_asc", label: "Alphabetical (A-Z)" },
];

function compareRowsForSort(
  a: ItemRankingRow,
  b: ItemRankingRow,
  sort: RankingsSortOption,
): number {
  const tieSku = a.sku.localeCompare(b.sku, undefined, {
    sensitivity: "base",
  });
  const stDesc = (r: ItemRankingRow): number =>
    r.sellThroughPercent === null ? -1 : r.sellThroughPercent;
  const stAsc = (r: ItemRankingRow): number =>
    r.sellThroughPercent === null ? 101 : r.sellThroughPercent;
  switch (sort) {
    case "qty_desc":
      return b.totalRecommendedQty - a.totalRecommendedQty || tieSku;
    case "qty_asc":
      return a.totalRecommendedQty - b.totalRecommendedQty || tieSku;
    case "times_desc":
      return (
        b.timesInPo - a.timesInPo ||
        b.totalRecommendedQty - a.totalRecommendedQty ||
        tieSku
      );
    case "sell_through_desc":
      return stDesc(b) - stDesc(a) || tieSku;
    case "sell_through_asc":
      return stAsc(a) - stAsc(b) || tieSku;
    case "name_asc":
      return (
        a.productName.localeCompare(b.productName, undefined, {
          sensitivity: "base",
        }) || tieSku
      );
  }
}

function truncateProductName(name: string): {
  display: string;
  truncated: boolean;
} {
  if (name.length <= PRODUCT_NAME_MAX_CHARS) {
    return { display: name, truncated: false };
  }
  return {
    display: `${name.slice(0, PRODUCT_NAME_MAX_CHARS).trimEnd()}…`,
    truncated: true,
  };
}

function sellThroughColorClass(pct: number | null): string {
  if (pct === null) return "text-[#9E9B92]";
  if (pct >= 70) return "text-[#2D5A3D] dark:text-[#6EBF9A]";
  if (pct >= 40) return "text-[#B45309] dark:text-[#FBB040]";
  return "text-[#991B1B] dark:text-[#FCA5A5]";
}

function ActionPill({ action }: { action: ItemRankingRow["intelligenceAction"] }) {
  if (action === "reorder_soon") {
    return (
      <span className="inline-flex rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-medium text-[#92400E] dark:bg-[#2D1F0A] dark:text-[#FBB040]">
        Reorder soon
      </span>
    );
  }
  if (action === "healthy") {
    return (
      <span className="inline-flex rounded-full bg-[#EBF2ED] px-2.5 py-0.5 text-[11px] font-medium text-[#2D5A3D] dark:bg-[#1A3028] dark:text-[#6EBF9A]">
        Healthy
      </span>
    );
  }
  return (
    <span className="inline-flex rounded-full bg-[#F1EFE8] px-2.5 py-0.5 text-[11px] font-medium text-[#6B6960] dark:bg-[#2A2A28] dark:text-[#9E9B92]">
      Review
    </span>
  );
}

const sectionHeading =
  "text-[13px] font-medium uppercase tracking-[0.06em] text-[#9E9B92]";

type RankRow = ItemRankingRow & { displayRank: number };

const FILTER_OPTIONS: { value: IntelligenceFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "reorder_soon", label: "Reorder soon" },
  { value: "healthy", label: "Healthy" },
  { value: "review", label: "Review" },
  { value: "dead_stock_risk", label: "Dead stock risk" },
];

export function AnalyticsRankingsSection(props: {
  rankings: ItemRankingRow[];
  hasSalesRecords: boolean;
}) {
  const compactTables = useCompactTables();
  const rowPad = compactTables ? "py-2" : "py-4";
  const headerCell = cn(
    "px-3 align-middle text-[11px] font-medium uppercase tracking-[0.06em] text-[#9E9B92]",
    rowPad,
  );
  const bodyCell = cn("px-3 align-middle", rowPad);

  const [filter, setFilter] = useState<IntelligenceFilter>("all");
  const [sort, setSort] = useState<RankingsSortOption>("qty_desc");
  const [openMenu, setOpenMenu] = useState<null | "sort">(null);
  const [introComplete, setIntroComplete] = useState(false);

  const filtered = useMemo(() => {
    if (filter === "all") return props.rankings;
    return props.rankings.filter((row) => {
      if (filter === "reorder_soon")
        return row.intelligenceAction === "reorder_soon";
      if (filter === "healthy") return row.intelligenceAction === "healthy";
      if (filter === "review") return row.intelligenceAction === "review";
      return row.deadStockRisk;
    });
  }, [props.rankings, filter]);

  const sortedRows = useMemo(() => {
    const copy = [...filtered];
    copy.sort((a, b) => compareRowsForSort(a, b, sort));
    return copy;
  }, [filtered, sort]);

  const rankedRows: RankRow[] = useMemo(
    () => sortedRows.map((row, i) => ({ ...row, displayRank: i + 1 })),
    [sortedRows],
  );

  const onIntroLastRowDone = () => setIntroComplete(true);

  const setSortMenuOpen = (open: boolean) => {
    setOpenMenu(open ? "sort" : null);
  };

  return (
    <div className="space-y-4">
      <h3 className={sectionHeading}>SKU intelligence</h3>

      <div className="flex flex-col gap-4 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setFilter(opt.value)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors",
                filter === opt.value
                  ? "border-[#2D5A3D] bg-[#EBF2ED] text-[#2D5A3D] dark:border-[#2D5A3D] dark:bg-[#1A3028] dark:text-[#6EBF9A]"
                  : "border-[#E5E3DC] bg-[#FFFFFF] text-[#6B6960] hover:bg-[#F7F6F3] dark:border-[#333331] dark:bg-[#262624] dark:text-[#9E9B92] dark:hover:bg-[#2A2A28]",
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <RankingsControlDropdown
          labelText="Sort by"
          value={sort}
          options={SORT_OPTIONS}
          onChange={setSort}
          isOpen={openMenu === "sort"}
          onOpenChange={setSortMenuOpen}
        />
      </div>

      <div className="overflow-x-auto rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] shadow-card dark:border-[#333331] dark:bg-[#262624] dark:shadow-none">
        <table className="w-full min-w-[960px] border-collapse text-left">
          <thead>
            <tr className="border-b border-[#E5E3DC] bg-[#FAFAF8] dark:border-[#333331] dark:bg-[#2A2A28]">
              <th className={cn(headerCell, "text-left")}>Rank</th>
              <th className={cn(headerCell, "text-left")}>SKU</th>
              <th className={cn(headerCell, "text-left")}>Product name</th>
              <th className={cn(headerCell, "text-right")}>Sell-through</th>
              <th className={cn(headerCell, "text-left")}>Velocity</th>
              <th className={cn(headerCell, "text-left")}>Est. reorder</th>
              <th className={cn(headerCell, "text-center")}>Dead stock</th>
              <th className={cn(headerCell, "text-right")}>Action</th>
            </tr>
          </thead>
          <tbody>
            {rankedRows.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="px-3 py-10 text-center text-[13px] text-[#6B6960] dark:text-[#9E9B92]"
                >
                  No items match this filter
                </td>
              </tr>
            ) : (
              <AnimatePresence>
                {rankedRows.map((row, rowIndex) => {
                  const nameInfo = truncateProductName(row.productName);
                  const isLastIntroRow =
                    rankedRows.length > 0 &&
                    rowIndex === rankedRows.length - 1 &&
                    !introComplete;
                  const transition = introComplete
                    ? { duration: 0.15 }
                    : {
                        delay: rowIndex * 0.04,
                        duration: 0.18,
                        ease: "easeOut" as const,
                      };
                  const stLabel =
                    row.sellThroughPercent === null
                      ? "—"
                      : `${Math.round(row.sellThroughPercent)}%`;
                  const stTitle =
                    row.sellThroughPercent === null
                      ? props.hasSalesRecords
                        ? `Based on ${row.unitsSold} units sold vs ${row.totalRecommendedQty} recommended`
                        : "Upload sales data to unlock sell-through"
                      : `Based on ${row.unitsSold} units sold vs ${row.totalRecommendedQty} recommended`;
                  const reorderWin = reorderWindowFromAvg(row.avgUnitsPerOrder);
                  const vel = velocityDisplay(row.timesInPo, row.productCategory);
                  return (
                    <motion.tr
                      key={row.productId}
                      layout
                      id={`rank-row-${row.productId}`}
                      className="border-b border-[#E5E3DC] bg-[#FFFFFF] last:border-b-0 hover:bg-[#F7F6F3] dark:border-[#333331] dark:bg-[#262624] dark:hover:bg-[#2A2A28]"
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{
                        opacity: 0,
                        transition: { duration: 0.15 },
                      }}
                      transition={transition}
                      onAnimationComplete={() => {
                        if (isLastIntroRow) {
                          onIntroLastRowDone();
                        }
                      }}
                    >
                      <td
                        className={cn(
                          bodyCell,
                          "text-[13px] font-medium whitespace-nowrap text-[#1A1915] dark:text-[#F1EFE8]",
                        )}
                      >
                        #{row.displayRank}
                      </td>
                      <td
                        className={cn(
                          bodyCell,
                          "min-w-[120px] text-[13px] font-medium whitespace-nowrap text-[#1A1915] dark:text-[#F1EFE8]",
                        )}
                        title={row.sku}
                      >
                        {row.sku}
                      </td>
                      <td
                        className={cn(
                          bodyCell,
                          "max-w-[160px] text-[13px] whitespace-nowrap text-[#6B6960] dark:text-[#9E9B92]",
                        )}
                        title={
                          nameInfo.truncated ? row.productName : undefined
                        }
                      >
                        {nameInfo.display}
                      </td>
                      <td
                        title={stTitle}
                        className={cn(
                          bodyCell,
                          "text-right text-[13px] font-medium whitespace-nowrap tabular-nums",
                          sellThroughColorClass(row.sellThroughPercent),
                        )}
                      >
                        {stLabel}
                      </td>
                      <td
                        className={cn(
                          bodyCell,
                          "text-[13px] text-[#6B6960] dark:text-[#9E9B92]",
                        )}
                      >
                        {vel}
                      </td>
                      <td
                        className={cn(
                          bodyCell,
                          "text-[13px] text-[#1A1915] dark:text-[#F1EFE8]",
                        )}
                      >
                        {reorderWin}
                      </td>
                      <td className={cn(bodyCell, "text-center")}>
                        {row.deadStockStale90 ? (
                          <span className="inline-flex rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-medium text-[#92400E] dark:bg-[#2D1F0A] dark:text-[#FBB040]">
                            90+ days
                          </span>
                        ) : null}
                      </td>
                      <td className={cn(bodyCell, "text-right")}>
                        <ActionPill action={row.intelligenceAction} />
                      </td>
                    </motion.tr>
                  );
                })}
              </AnimatePresence>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
