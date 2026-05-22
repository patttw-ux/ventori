export function NeedsAttentionSkeleton() {
  return (
    <section className="space-y-4 px-10 pt-10" aria-busy aria-label="Loading needs attention">
      <div className="h-4 w-48 rounded bg-[#E5E3DC]/80 dark:bg-[#333331]/80" />
      <div className="h-3 w-72 max-w-full rounded bg-[#E5E3DC]/60 dark:bg-[#333331]/60" />
      <div className="space-y-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="flex items-center gap-3 rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] px-4 py-3 shadow-card dark:border-[#333331] dark:bg-[#262624] dark:shadow-none"
          >
            <div className="h-4 w-20 rounded bg-[#E5E3DC]/80 dark:bg-[#333331]/80" />
            <div className="h-4 flex-1 rounded bg-[#E5E3DC]/60 dark:bg-[#333331]/60" />
            <div className="h-6 w-24 rounded-full bg-[#E5E3DC]/70 dark:bg-[#333331]/70" />
          </div>
        ))}
      </div>
    </section>
  );
}

export function CatalogSectionSkeleton() {
  return (
    <section className="space-y-4 px-10 pt-10" aria-busy aria-label="Loading catalog">
      <div className="h-4 w-40 rounded bg-[#E5E3DC]/80 dark:bg-[#333331]/80" />
      <div className="h-3 w-56 rounded bg-[#E5E3DC]/60 dark:bg-[#333331]/60" />
      <div className="flex flex-wrap gap-3">
        <div className="h-9 w-full max-w-xs rounded-[8px] bg-[#E5E3DC]/70 dark:bg-[#333331]/70" />
        <div className="h-9 w-60 rounded-[8px] bg-[#E5E3DC]/70 dark:bg-[#333331]/70" />
      </div>
      <div className="overflow-hidden rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] shadow-card dark:border-[#333331] dark:bg-[#262624] dark:shadow-none">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="flex items-center gap-4 border-b border-[#E5E3DC] px-6 py-4 last:border-b-0 dark:border-[#333331]"
          >
            <div className="h-4 w-24 rounded bg-[#E5E3DC]/80 dark:bg-[#333331]/80" />
            <div className="h-4 flex-1 rounded bg-[#E5E3DC]/60 dark:bg-[#333331]/60" />
            <div className="h-4 w-12 rounded bg-[#E5E3DC]/50 dark:bg-[#333331]/50" />
            <div className="h-4 w-16 rounded bg-[#E5E3DC]/50 dark:bg-[#333331]/50" />
            <div className="h-4 w-20 rounded bg-[#E5E3DC]/50 dark:bg-[#333331]/50" />
          </div>
        ))}
      </div>
    </section>
  );
}

export function ImportGateSkeleton() {
  return (
    <div className="mx-10 mt-12 border-t border-[#E5E3DC] pt-10 pb-10 dark:border-[#333331]" aria-busy aria-label="Loading import section">
      <div className="h-4 w-44 rounded bg-[#E5E3DC]/80 dark:bg-[#333331]/80" />
      <div className="mt-2 h-3 max-w-xl rounded bg-[#E5E3DC]/60 dark:bg-[#333331]/60" />
      <div className="mt-6 min-h-[160px] rounded-[12px] border border-[#E5E3DC] bg-[#FAFAF8] p-6 dark:border-[#333331] dark:bg-[#1C1C1A]">
        <div className="h-9 w-full max-w-md rounded-[8px] bg-[#E5E3DC]/70 dark:bg-[#333331]/70" />
        <div className="mt-4 h-4 w-full max-w-sm rounded bg-[#E5E3DC]/50 dark:bg-[#333331]/50" />
      </div>
    </div>
  );
}
