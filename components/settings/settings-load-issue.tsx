import Link from "next/link";

import type { LoadStoreFailure } from "@/lib/settings/load-store-for-user";

export function SettingsLoadIssue(props: { error: LoadStoreFailure }) {
  if (props.error.kind === "unauthenticated") return null;

  if (props.error.kind === "missing_jwt") {
    return (
      <p className="text-[15px] text-[#6B6960] dark:text-[#9E9B92]">
        Sign-in session is missing the Supabase JWT. Check your Clerk JWT template named{" "}
        <span className="font-mono text-[#1A1915] dark:text-[#F1EFE8]">supabase</span>.
      </p>
    );
  }

  if (props.error.kind === "no_store") {
    return (
      <div className="mx-auto space-y-4 text-center">
        <p className="text-[15px] leading-relaxed text-[#6B6960] dark:text-[#9E9B92]">
          Set up your store by uploading your sales data first. Your store record is created when you
          start using Ventori.
        </p>
        <Link
          href="/inventory"
          className="inline-flex h-9 items-center justify-center rounded-[8px] bg-[#2D5A3D] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#244832]"
        >
          Go to Inventory
        </Link>
      </div>
    );
  }

  const message =
    props.error.kind === "supabase_init" || props.error.kind === "query_failed"
      ? props.error.message
      : "Something went wrong.";

  return <p className="text-[15px] text-[#6B6960] dark:text-[#9E9B92]">{message}</p>;
}
