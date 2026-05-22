import type { ItemRankingRow } from "@/lib/analytics/server-data";
import type { PurchaseOrderListRow } from "@/lib/purchase-orders/server-data";
import { cn } from "@/lib/utils";

export function PoStatusBadge({
  status,
}: {
  status: PurchaseOrderListRow["status"];
}) {
  if (status === "draft") {
    return (
      <span className="inline-flex rounded-full bg-[#F1EFE8] px-2.5 py-0.5 text-[11px] font-medium text-[#6B6960] dark:bg-[#2A2A28] dark:text-[#9E9B92]">
        Draft
      </span>
    );
  }
  if (status === "approved") {
    return (
      <span className="inline-flex rounded-full bg-[#EBF2ED] px-2.5 py-0.5 text-[11px] font-medium text-[#2D5A3D] dark:bg-[#1A3028] dark:text-[#6EBF9A]">
        Approved
      </span>
    );
  }
  return (
    <span className="inline-flex rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-medium text-[#2563EB] dark:bg-[#0A1628] dark:text-[#60A5FA]">
      Sent
    </span>
  );
}

export function PoLineVelocityBadge({
  status,
}: {
  status: ItemRankingRow["status"];
}) {
  const classes =
    status === "high"
      ? "bg-[#EBF2ED] text-[#2D5A3D] dark:bg-[#1A3028] dark:text-[#6EBF9A]"
      : status === "medium"
        ? "bg-[#FEF3C7] text-[#92400E] dark:bg-[#2D1F0A] dark:text-[#FBB040]"
        : "bg-[#F1EFE8] text-[#6B6960] dark:bg-[#2A2A28] dark:text-[#9E9B92]";
  const label =
    status === "high" ? "High" : status === "medium" ? "Medium" : "Watch";
  return (
    <span
      className={cn(
        "inline-flex min-w-[70px] justify-center rounded-full px-2.5 py-0.5 text-center text-[11px] font-medium",
        classes,
      )}
    >
      {label}
    </span>
  );
}
