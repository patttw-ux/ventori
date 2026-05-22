import { Suspense } from "react";

import { Header } from "@/components/layout/header";
import { OrdersListBody } from "@/components/orders/orders-list-body";
import { OrdersListSkeleton } from "@/components/orders/orders-list-skeleton";

export default function OrdersPage() {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <Header title="Purchase Orders" />
      <Suspense fallback={<OrdersListSkeleton />}>
        <OrdersListBody />
      </Suspense>
    </div>
  );
}
