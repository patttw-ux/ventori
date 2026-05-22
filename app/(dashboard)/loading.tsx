export default function DashboardLoading() {
  return (
    <div
      className="flex flex-1 flex-col justify-start px-10 py-10"
      aria-busy
      aria-label="Loading"
    >
      <div className="mb-8 h-[52px] w-full shrink-0 border-b border-[#E5E3DC] bg-[#FFFFFF]" />
      <div className="max-w-xl space-y-4">
        <div className="h-10 w-full rounded-[8px] bg-[#E5E3DC]/70" />
        <div className="h-4 w-5/6 rounded-[8px] bg-[#E5E3DC]/50" />
        <div className="h-4 w-4/6 rounded-[8px] bg-[#E5E3DC]/50" />
        <div className="h-4 w-3/6 rounded-[8px] bg-[#E5E3DC]/50" />
      </div>
      <p className="mt-8 max-w-xl text-[14px] font-normal leading-[1.5] text-[#9E9B92]">
        Loading dashboard… connecting to your store data.
      </p>
    </div>
  );
}
