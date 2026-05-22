import type { ReactNode } from "react";

import { SettingsLayoutChrome } from "@/components/settings/settings-shell";

export default function SettingsLayout(props: Readonly<{ children: ReactNode }>) {
  return <SettingsLayoutChrome>{props.children}</SettingsLayoutChrome>;
}
