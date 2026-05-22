"use client";

import { useState } from "react";
import { useClerk, useUser } from "@clerk/nextjs";

import {
  settingsCardClass,
  settingsInputClassWithState,
} from "@/components/settings/settings-field-styles";
import { cn } from "@/lib/utils";

export function truncateStoreId(id: string): string {
  return id.length <= 8 ? id : id.slice(0, 8);
}

export function SettingsAccountPageSection(props: { storeId: string }) {
  const { user, isLoaded } = useUser();
  const { signOut } = useClerk();

  const email =
    user?.primaryEmailAddress?.emailAddress ??
    user?.emailAddresses[0]?.emailAddress ??
    "";

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [phrase, setPhrase] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const runDelete = async () => {
    setBusy(true);
    setDone(null);
    try {
      const res = await fetch("/api/account/delete", { method: "DELETE" });
      const raw: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const e =
          typeof raw === "object" && raw !== null && "error" in raw &&
          typeof (raw as { error?: unknown }).error === "string"
            ? (raw as { error: string }).error
            : undefined;
        alert(e ?? "Could not delete account.");
        return;
      }
      await signOut({ redirectUrl: "/sign-in" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8 pb-10">
      <section>
        <h1 className="text-[20px] font-medium text-[#1A1915] dark:text-[#F1EFE8]">Account</h1>
      </section>

      <section className={cn(settingsCardClass, "space-y-4")} aria-labelledby="acct-info-heading">
        <h2 id="acct-info-heading" className="text-[16px] font-medium text-[#1A1915] dark:text-[#F1EFE8]">
          Account information
        </h2>

        <div className="flex flex-col gap-1">
          <label htmlFor="acct-email" className="text-[13px] text-[#6B6960] dark:text-[#9E9B92]">
            Email
          </label>
          <input
            id="acct-email"
            readOnly
            value={isLoaded ? email : "…"}
            className="h-9 cursor-not-allowed rounded-[8px] border border-[#E5E3DC] bg-[#F7F6F3] px-3 text-[13px] text-[#6B6960] outline-none dark:border-[#333331] dark:bg-[#2A2A28] dark:text-[#9E9B92]"
          />
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-[13px] text-[#6B6960] dark:text-[#9E9B92]">Store ID</span>
          <p
            className="h-9 flex items-center rounded-[8px] border border-[#E5E3DC] bg-[#F7F6F3] px-3 font-mono text-[13px] text-[#6B6960] dark:border-[#333331] dark:bg-[#2A2A28]"
            title={props.storeId}
          >
            {truncateStoreId(props.storeId)}
          </p>
          <p className="text-[12px] text-[#9E9B92]">Reference when contacting support</p>
        </div>

        <a
          href="https://clerk.com"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block text-[13px] text-[#2D5A3D] underline-offset-2 hover:underline"
        >
          Manage your Clerk account →
        </a>

        <p className="text-[12px] text-[#9E9B92]">
          Account security is managed by Clerk. Ventori never stores your password.
        </p>
      </section>

      <section
        className="rounded-[12px] border border-red-200 bg-red-50/20 p-6 dark:border-red-900/60 dark:bg-red-950/20"
        aria-labelledby="acct-danger-heading"
      >
        <h2 id="acct-danger-heading" className="text-[16px] font-medium text-red-700 dark:text-red-400">
          Danger zone
        </h2>
        <p className="mt-2 text-[14px] text-[#6B6960] dark:text-[#9E9B92]">
          Permanently delete your Ventori account and all associated data including products, orders,
          and settings.
        </p>
        {done !== null ? <p className="mt-3 text-[13px] text-[#2D5A3D]">{done}</p> : null}

        {!deleteOpen ? (
          <button
            type="button"
            className="mt-4 h-9 rounded-[8px] border border-[#991B1B]/50 px-4 text-[13px] font-medium text-[#991B1B]"
            onClick={() => {
              setDeleteOpen(true);
              setPhrase("");
            }}
          >
            Delete account
          </button>
        ) : (
          <div className="mt-4 space-y-3 rounded-[8px] border border-red-100 bg-white/60 p-4 dark:border-red-950 dark:bg-neutral-950/40">
            <p className="text-[13px] font-medium text-[#1A1915] dark:text-[#F1EFE8]">
              Type DELETE to confirm:
            </p>
            <input
              value={phrase}
              onChange={(e) => setPhrase(e.target.value)}
              className={settingsInputClassWithState(false)}
              autoComplete="off"
            />
            <div className="flex gap-2">
              <button
                type="button"
                disabled={phrase !== "DELETE" || busy}
                onClick={() => void runDelete()}
                className={cn(
                  "h-9 rounded-[8px] px-4 text-[13px] font-medium text-white",
                  phrase === "DELETE" ? "bg-[#991B1B]" : "cursor-not-allowed bg-red-200 text-red-100",
                )}
              >
                Permanently delete
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeleteOpen(false);
                  setPhrase("");
                }}
                className="h-9 rounded-[8px] border border-[#E5E3DC] px-4 dark:border-[#333331]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
