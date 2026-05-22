"use client";

import Link from "next/link";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-[50vh] flex-1 flex-col items-start gap-8 p-10">
      <div className="max-w-xl space-y-3">
        <p className="text-[13px] font-medium text-[#2D5A3D]">Something broke</p>
        <h2 className="text-[20px] font-medium leading-[1.2] tracking-[-0.01em] text-[#1A1915]">
          {error.message}
        </h2>
        <p className="text-[14px] font-normal leading-[1.5] text-[#6B6960]">
          Reload the dashboard. If Clerk or Supabase keys are still placeholders, replace them and
          restart the dev server.
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="rounded-[8px] border border-transparent bg-[#2D5A3D] px-5 py-2 text-[13px] font-medium text-[#FFFFFF]"
        >
          Try again
        </button>
        <Link
          href="/sign-in"
          className="rounded-[8px] border border-[#E5E3DC] bg-[#FFFFFF] px-5 py-2 text-[13px] font-medium text-[#1A1915]"
        >
          Sign in again
        </Link>
      </div>
    </div>
  );
}
