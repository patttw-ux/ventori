import { Suspense } from "react";

import {
  InventoryAttentionSlot,
  InventoryCatalogSlot,
  InventoryGateSlot,
} from "@/components/inventory/inventory-slots";
import {
  CatalogSectionSkeleton,
  ImportGateSkeleton,
  NeedsAttentionSkeleton,
} from "@/components/inventory/inventory-page-skeleton";
import { Header } from "@/components/layout/header";

export default function InventoryPage() {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <Header title="Inventory" />
      <Suspense fallback={<NeedsAttentionSkeleton />}>
        <InventoryAttentionSlot />
      </Suspense>
      <Suspense fallback={<CatalogSectionSkeleton />}>
        <InventoryCatalogSlot />
      </Suspense>
      <Suspense fallback={<ImportGateSkeleton />}>
        <InventoryGateSlot />
      </Suspense>
    </div>
  );
}
