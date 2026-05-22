export default function PurchaseOrderDetailLoading() {
  return (
    <div
      className="flex-1 space-y-8 px-10 py-10"
      aria-busy
      aria-label="Loading purchase order"
    >
      <div className="h-4 w-48 rounded bg-[#E5E3DC]/80" />
      <div className="h-8 max-w-md rounded bg-[#E5E3DC]/70" />
      <div className="h-12 w-full max-w-lg rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] p-4 shadow-card">
        <div className="h-6 w-40 rounded bg-[#E5E3DC]/60" />
      </div>
      <div className="h-48 w-full rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] shadow-card">
        <div className="space-y-3 p-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-4 w-full rounded bg-[#E5E3DC]/50" />
          ))}
        </div>
      </div>
    </div>
  );
}
