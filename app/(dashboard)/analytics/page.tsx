import { Suspense } from "react";

import { AnalyticsBody } from "@/components/analytics/analytics-body";
import { AnalyticsExternalPlaceholders } from "@/components/analytics/analytics-external-placeholders";
import { AnalyticsSkeleton } from "@/components/analytics/analytics-skeleton";
import { Header } from "@/components/layout/header";

export default function AnalyticsPage() {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <Header title="Analytics" />
      <Suspense fallback={<AnalyticsSkeleton />}>
        <AnalyticsBody />
      </Suspense>
      <AnalyticsExternalPlaceholders />
    </div>
  );
}
