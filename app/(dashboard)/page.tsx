import { Suspense } from "react";

import { DashboardHomeBody } from "@/components/dashboard/dashboard-home-body";
import { DashboardHomeSkeleton } from "@/components/dashboard/dashboard-home-skeleton";
import { Header } from "@/components/layout/header";

export default function DashboardHomePage() {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <Header title="Dashboard" />
      <Suspense fallback={<DashboardHomeSkeleton />}>
        <DashboardHomeBody />
      </Suspense>
    </div>
  );
}
