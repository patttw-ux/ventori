import type { ReactNode } from "react";

import { Header } from "@/components/layout/header";
import { SettingsSubNav } from "@/components/settings/settings-sub-nav";

export function SettingsLayoutChrome(props: { children: ReactNode }) {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <Header title="Settings" />
      <div className="flex min-h-0 flex-1">
        <SettingsSubNav />
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-background dark:bg-[#1C1C1A]">
          <div className="mx-auto w-full max-w-[680px] px-8 py-8">{props.children}</div>
        </main>
      </div>
    </div>
  );
}
