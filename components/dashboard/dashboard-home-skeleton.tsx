export function DashboardHomeSkeleton() {
  return (
    <div className="flex-1 space-y-10 px-10 py-10" aria-busy aria-label="Loading dashboard">
      <div className="h-5 w-64 max-w-full rounded-[8px] bg-[#E5E3DC]/80" />
      <div className="space-y-2">
        <div className="h-4 w-full max-w-2xl rounded bg-[#E5E3DC]/80" />
        <div className="h-4 w-3/4 max-w-xl rounded bg-[#E5E3DC]/80" />
      </div>
      <div className="space-y-4">
        <div className="h-3 w-28 rounded bg-[#E5E3DC]/80" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] px-6 py-5 shadow-card dark:border-[#333331] dark:bg-[#262624] dark:shadow-none"
            >
              <div className="h-3 w-32 rounded bg-[#E5E3DC]/80" />
              <div className="mt-1 h-3 w-20 rounded bg-[#E5E3DC]/60" />
              <div className="mt-3 h-6 w-16 rounded bg-[#E5E3DC]/60" />
              <div className="mt-2 h-3 w-24 rounded bg-[#E5E3DC]/60" />
            </div>
          ))}
        </div>
      </div>
      <div className="space-y-4">
        <div className="h-3 w-44 rounded bg-[#E5E3DC]/80" />
        <div className="space-y-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="flex flex-col gap-4 rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] px-5 py-4 shadow-card sm:flex-row sm:items-start sm:justify-between dark:border-[#333331] dark:bg-[#262624] dark:shadow-none"
            >
              <div className="min-w-0 flex-1 space-y-2">
                <div className="h-4 max-w-xs rounded bg-[#E5E3DC]/80" />
                <div className="h-3 max-w-md rounded bg-[#E5E3DC]/60" />
              </div>
              <div className="h-7 w-28 shrink-0 rounded-[min(var(--radius-md),12px)] bg-[#E5E3DC]/60" />
            </div>
          ))}
        </div>
      </div>
      <div className="space-y-4">
        <div className="h-3 w-44 rounded bg-[#E5E3DC]/80" />
        <div className="rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] px-6 py-5 shadow-card dark:border-[#333331] dark:bg-[#262624] dark:shadow-none">
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <div className="h-3 w-28 rounded bg-[#E5E3DC]/80" />
                <div className="h-6 w-20 rounded bg-[#E5E3DC]/60" />
              </div>
            ))}
          </div>
          <div className="mt-4 h-3 w-3/4 max-w-md rounded bg-[#E5E3DC]/60" />
        </div>
      </div>
    </div>
  );
}
