import { DashboardHomeError } from "@/components/dashboard/dashboard-home-error";
import { OrdersListClient } from "@/components/orders/orders-list-client";
import { loadPurchaseOrdersList } from "@/lib/purchase-orders/server-data";

export async function OrdersListBody() {
  const data = await loadPurchaseOrdersList();

  if (!data.ok) {
    return (
      <div className="flex-1 px-10 py-10">
        <DashboardHomeError reason={data.reason} message={data.message} />
      </div>
    );
  }

  return <OrdersListClient orders={data.orders} counts={data.counts} />;
}
