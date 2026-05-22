import { loadDashboardHomeData } from "@/lib/dashboard/server-data";

import { DashboardBriefingAttention } from "./dashboard-briefing-attention";
import { DashboardGreeting } from "./dashboard-greeting";
import { DashboardHomeError } from "./dashboard-home-error";
import { DashboardInventorySnapshot } from "./dashboard-inventory-snapshot";
import { DashboardMorningBriefing } from "./dashboard-morning-briefing";
import { DashboardTopMovers } from "./dashboard-top-movers";

export async function DashboardHomeBody() {
  const data = await loadDashboardHomeData();

  if (!data.ok) {
    return <DashboardHomeError reason={data.reason} message={data.message} />;
  }

  const storeLabel = data.storeDisplayName ?? "your store";

  return (
    <div className="flex-1 space-y-10 px-10 py-10">
      <DashboardGreeting storeLabel={storeLabel} />
      <DashboardMorningBriefing storeId={data.storeId} />
      <DashboardTopMovers topMovers={data.topMovers} />
      <DashboardBriefingAttention
        storeId={data.storeId}
        briefingAlerts={data.briefingAlerts}
        analyticsNudgeEligible={data.analyticsNudgeEligible}
      />
      <DashboardInventorySnapshot
        productsCount={data.productsCount}
        reorderRiskSkuCount={data.reorderRiskSkuCount}
        latestPoGeneratedAt={data.latestPoGeneratedAt}
        sentPoCount={data.sentPoCount}
      />
    </div>
  );
}
