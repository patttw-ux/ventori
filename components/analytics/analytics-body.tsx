import Link from "next/link";

import { AnalyticsCategoryBreakdown } from "@/components/analytics/analytics-category-breakdown";
import { AnalyticsFutureLocks } from "@/components/analytics/analytics-future-locks";
import { AnalyticsMetrics } from "@/components/analytics/analytics-metrics";
import { AnalyticsRankingsSection } from "@/components/analytics/analytics-rankings-section";
import { AnalyticsSummaryCard } from "@/components/analytics/analytics-summary-card";
import { DashboardHomeError } from "@/components/dashboard/dashboard-home-error";
import { loadAnalyticsData } from "@/lib/analytics/server-data";

const sectionHeading =
  "text-[13px] font-medium uppercase tracking-[0.06em] text-[#9E9B92]";

export async function AnalyticsBody() {
  const data = await loadAnalyticsData();

  if (!data.ok) {
    return (
      <DashboardHomeError reason={data.reason} message={data.message} />
    );
  }

  const {
    storeId,
    hasLineItems,
    totalUnitsOrderedApprovedPo,
    leadingCollectionDisplayName,
    leadingCollectionUnits,
    avgSellThroughPercent,
    hasSalesRecords,
    deadStockRiskCount,
    singleOrderSkuCount,
    categoryBreakdown,
    grandTotalUnitsForBreakdown,
    rankings,
  } = data;

  return (
    <div className="flex-1 space-y-10 px-10 py-10">
      <section className="space-y-4">
        <h2 className={sectionHeading}>Internal analytics</h2>

        {!hasLineItems ? (
          <div className="rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] px-8 py-10 shadow-card dark:border-[#333331] dark:bg-[#262624] dark:shadow-none">
            <p className="text-[14px] leading-[1.5] text-[#6B6960] dark:text-[#9E9B92]">
              No data yet — upload a sales report and generate your first
              purchase order to unlock analytics.{" "}
              <Link
                href="/inventory"
                className="font-medium text-[#2D5A3D] underline-offset-2 hover:underline"
              >
                Go to inventory
              </Link>
            </p>
          </div>
        ) : (
          <>
            <div className="space-y-4">
              <h3 className={sectionHeading}>AI intelligence summary</h3>
              <AnalyticsSummaryCard storeId={storeId} />
            </div>

            <AnalyticsMetrics
              totalUnitsOrderedApprovedPo={totalUnitsOrderedApprovedPo}
              leadingCollectionDisplayName={leadingCollectionDisplayName}
              leadingCollectionUnits={leadingCollectionUnits}
              avgSellThroughPercent={avgSellThroughPercent}
              hasSalesRecords={hasSalesRecords}
              deadStockRiskCount={deadStockRiskCount}
              singleOrderSkuCount={singleOrderSkuCount}
            />

            <AnalyticsRankingsSection
              rankings={rankings}
              hasSalesRecords={hasSalesRecords}
            />

            <AnalyticsCategoryBreakdown
              rows={categoryBreakdown}
              grandTotalUnits={grandTotalUnitsForBreakdown}
            />

            <div className="space-y-4">
              <h3 className={sectionHeading}>Coming next</h3>
              <AnalyticsFutureLocks />
            </div>
          </>
        )}
      </section>
    </div>
  );
}
