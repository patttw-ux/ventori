import { cn } from "@/lib/utils";

const STALE_DAYS = 14;

function formatShortDate(iso: string | null): string | null {
  if (iso === null) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  }).format(new Date(t));
}

function daysSince(iso: string | null): number | null {
  if (iso === null) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return Math.floor((Date.now() - t) / (24 * 60 * 60 * 1000));
}

type StatProps = {
  label: string;
  value: string;
  valueClassName?: string;
  caption?: string;
};

function Stat({ label, value, valueClassName, caption }: StatProps) {
  return (
    <div className="flex flex-col">
      <span className="text-[12px] font-normal leading-[1.5] text-[#9E9B92]">
        {label}
      </span>
      <span
        className={cn(
          "mt-1 text-[20px] font-medium leading-[1.2] tracking-[-0.01em] text-[#1A1915] dark:text-[#F1EFE8]",
          valueClassName,
        )}
      >
        {value}
      </span>
      {caption !== undefined ? (
        <span className="mt-1 text-[12px] font-normal leading-[1.5] text-[#9E9B92]">
          {caption}
        </span>
      ) : null}
    </div>
  );
}

export function DashboardInventorySnapshot(props: {
  productsCount: number;
  reorderRiskSkuCount: number;
  latestPoGeneratedAt: string | null;
  sentPoCount: number;
}) {
  const lastUploadDays = daysSince(props.latestPoGeneratedAt);
  const isStale =
    props.latestPoGeneratedAt === null ||
    lastUploadDays === null ||
    lastUploadDays > STALE_DAYS;

  const lastUploadShort = formatShortDate(props.latestPoGeneratedAt);
  const lastUploadValue = lastUploadShort ?? "Never";

  const reorderColor =
    props.reorderRiskSkuCount > 0
      ? "text-red-600 dark:text-red-400"
      : "text-[#2D5A3D] dark:text-[#A7C4B0]";

  const lastUploadColor = isStale
    ? "text-amber-700 dark:text-amber-300"
    : "text-[#2D5A3D] dark:text-[#A7C4B0]";

  const sentPoColor =
    props.sentPoCount > 0
      ? "text-amber-700 dark:text-amber-300"
      : "text-[#2D5A3D] dark:text-[#A7C4B0]";

  let statusLine: string;
  if (isStale) {
    statusLine =
      "Your data may be outdated — upload a new sales report for fresh recommendations";
  } else if (props.reorderRiskSkuCount > 0) {
    const n = props.reorderRiskSkuCount;
    statusLine = `${n} SKU${n === 1 ? "" : "s"} flagged for reorder based on recent purchase velocity`;
  } else {
    statusLine = "Inventory data looks up to date";
  }

  return (
    <section className="space-y-4">
      <h2 className="border-b border-[#E5E3DC] pb-2 text-[13px] font-medium uppercase tracking-[0.06em] text-[#9E9B92] dark:border-[#333331]">
        Inventory snapshot
      </h2>
      <div className="rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] px-6 py-5 shadow-card dark:border-[#333331] dark:bg-[#262624] dark:shadow-none">
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <Stat
            label="SKUs tracked"
            value={String(props.productsCount)}
          />
          <Stat
            label="At reorder risk"
            value={String(props.reorderRiskSkuCount)}
            valueClassName={reorderColor}
          />
          <Stat
            label="Last data upload"
            value={lastUploadValue}
            valueClassName={lastUploadColor}
          />
          <Stat
            label="Open POs"
            value={String(props.sentPoCount)}
            valueClassName={sentPoColor}
            caption="Sent to vendors"
          />
        </div>
        <p className="mt-4 text-[13px] font-normal leading-[1.5] text-[#6B6960] dark:text-[#9E9B92]">
          {statusLine}
        </p>
      </div>
    </section>
  );
}
