export function OrdersListSkeleton() {
  return (
    <div className="flex-1 space-y-8 px-10 py-10" aria-busy aria-label="Loading purchase orders">
      <div className="h-5 w-48 rounded bg-[#E5E3DC]/80 dark:bg-[#333331]/80" />
      <div className="flex flex-wrap gap-6 border-b border-[#E5E3DC] pb-4 dark:border-[#333331]">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-5 w-28 rounded bg-[#E5E3DC]/70 dark:bg-[#333331]/70" />
        ))}
      </div>
      <div className="space-y-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] p-5 shadow-card dark:border-[#333331] dark:bg-[#262624] dark:shadow-none"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-2">
                <div className="h-4 w-40 rounded bg-[#E5E3DC]/80 dark:bg-[#333331]/80" />
                <div className="h-3 w-64 rounded bg-[#E5E3DC]/60 dark:bg-[#333331]/60" />
              </div>
              <div className="h-9 w-24 rounded-[8px] bg-[#E5E3DC]/70 dark:bg-[#333331]/70" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
