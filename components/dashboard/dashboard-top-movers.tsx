import { ArrowUp } from "lucide-react";
import Link from "next/link";

import type { TopMover } from "@/lib/dashboard/briefing-types";

function pluralize(count: number, singular: string, plural?: string): string {
  return count === 1 ? singular : (plural ?? `${singular}s`);
}

function MoverCard({ mover }: { mover: TopMover }) {
  return (
    <Link
      href={`/inventory?highlight=${encodeURIComponent(mover.sku)}`}
      className="group flex flex-col rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] px-6 py-5 shadow-card transition-colors duration-200 ease-out hover:border-[#C8C5BC] hover:bg-[#F7F6F3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D5A3D]/40 focus-visible:ring-offset-2 focus-visible:ring-offset-[#F7F6F3] dark:border-[#333331] dark:bg-[#262624] dark:shadow-none dark:hover:bg-[#2A2A28] dark:focus-visible:ring-offset-[#1C1C1A]"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 truncate text-[14px] font-medium leading-[1.4] text-[#1A1915] dark:text-[#F1EFE8]">
          {mover.name}
        </p>
        <ArrowUp
          aria-hidden
          className="size-4 shrink-0 text-[#2D5A3D] dark:text-[#A7C4B0]"
        />
      </div>
      <p className="mt-1 truncate text-[12px] font-normal leading-[1.5] text-[#9E9B92]">
        {mover.sku}
      </p>
      <p className="mt-3 text-[24px] font-medium leading-[1.2] tracking-[-0.01em] text-[#1A1915] dark:text-[#F1EFE8]">
        {mover.totalUnitsRecommended}
      </p>
      <p className="mt-1 text-[13px] font-normal leading-[1.5] text-[#9E9B92]">
        across {mover.orderCount} {pluralize(mover.orderCount, "order")}
      </p>
    </Link>
  );
}

export function DashboardTopMovers({ topMovers }: { topMovers: TopMover[] }) {
  return (
    <section className="space-y-4">
      <h2 className="border-b border-[#E5E3DC] pb-2 text-[13px] font-medium uppercase tracking-[0.06em] text-[#9E9B92] dark:border-[#333331]">
        Top movers
      </h2>
      {topMovers.length === 0 ? (
        <Link
          href="/upload"
          className="block rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] px-6 py-5 shadow-card transition-colors duration-200 ease-out hover:border-[#C8C5BC] hover:bg-[#F7F6F3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D5A3D]/40 focus-visible:ring-offset-2 focus-visible:ring-offset-[#F7F6F3] dark:border-[#333331] dark:bg-[#262624] dark:shadow-none dark:hover:bg-[#2A2A28] dark:focus-visible:ring-offset-[#1C1C1A]"
        >
          <p className="text-[14px] font-medium leading-[1.4] text-[#1A1915] dark:text-[#F1EFE8]">
            No movers yet
          </p>
          <p className="mt-1 text-[13px] font-normal leading-[1.5] text-[#6B6960] dark:text-[#9E9B92]">
            Upload a sales report to see your top products.
          </p>
        </Link>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
          {topMovers.map((mover) => (
            <MoverCard key={mover.productId} mover={mover} />
          ))}
        </div>
      )}
    </section>
  );
}
