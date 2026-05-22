import { notFound } from "next/navigation";

import { DashboardHomeError } from "@/components/dashboard/dashboard-home-error";
import { Header } from "@/components/layout/header";
import { PurchaseOrderDetailView } from "@/components/orders/purchase-order-detail-view";
import { loadPurchaseOrderDetail } from "@/lib/purchase-orders/server-data";

export default async function PurchaseOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const data = await loadPurchaseOrderDetail(id);

  if (!data.ok) {
    if (data.reason === "query_failed") {
      const m = data.message ?? "";
      if (m === "Not found." || m === "Invalid id.") {
        notFound();
      }
    }
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <Header title="Purchase order" />
        <div className="flex-1 px-10 py-10">
          <DashboardHomeError reason={data.reason} message={data.message} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <Header title="Purchase order" />
      <PurchaseOrderDetailView
        purchaseOrder={data.purchaseOrder}
        lines={data.lines}
      />
    </div>
  );
}
