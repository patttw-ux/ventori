export function AnalyticsSkeleton() {
  return (
    <div
      className="flex-1 space-y-10 px-10 py-10"
      aria-busy
      aria-label="Loading analytics"
    >
      <div className="space-y-4">
        <div className="h-4 w-40 rounded bg-[#E5E3DC]/80 dark:bg-[#333331]/80" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] px-8 py-6 shadow-card dark:border-[#333331] dark:bg-[#262624] dark:shadow-none"
            >
              <div className="h-3 w-24 rounded bg-[#E5E3DC]/80 dark:bg-[#333331]/80" />
              <div className="mt-4 h-8 w-16 rounded bg-[#E5E3DC]/60 dark:bg-[#333331]/60" />
            </div>
          ))}
        </div>
      </div>
      <div className="space-y-4">
        <div className="h-4 w-32 rounded bg-[#E5E3DC]/80 dark:bg-[#333331]/80" />
        <div className="overflow-hidden rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] shadow-card dark:border-[#333331] dark:bg-[#262624] dark:shadow-none">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="flex items-center gap-4 border-b border-[#E5E3DC] px-8 py-4 last:border-b-0 dark:border-[#333331]"
            >
              <div className="h-4 w-8 rounded bg-[#E5E3DC]/80 dark:bg-[#333331]/80" />
              <div className="h-4 flex-1 rounded bg-[#E5E3DC]/60 dark:bg-[#333331]/60" />
              <div className="h-6 w-16 rounded-[8px] bg-[#E5E3DC]/60 dark:bg-[#333331]/60" />
            </div>
          ))}
        </div>
      </div>
      <div className="space-y-4">
        <div className="h-4 w-36 rounded bg-[#E5E3DC]/80 dark:bg-[#333331]/80" />
        <div className="min-h-[120px] rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] px-8 py-6 shadow-card dark:border-[#333331] dark:bg-[#262624] dark:shadow-none">
          <div className="h-9 w-40 rounded-[8px] bg-[#E5E3DC]/70 dark:bg-[#333331]/70" />
          <div className="mt-4 h-4 w-full max-w-md rounded bg-[#E5E3DC]/50 dark:bg-[#333331]/50" />
          <div className="mt-2 h-4 w-full max-w-sm rounded bg-[#E5E3DC]/40 dark:bg-[#333331]/40" />
        </div>
      </div>
    </div>
  );
}
