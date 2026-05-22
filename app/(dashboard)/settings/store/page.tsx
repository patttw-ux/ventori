import { SettingsLoadIssue } from "@/components/settings/settings-load-issue";
import { SettingsStoreSection } from "@/components/settings/sections/settings-store-section";
import { loadStoreForUser } from "@/lib/settings/load-store-for-user";

export default async function SettingsStorePage() {
  const result = await loadStoreForUser();
  if (!result.ok) {
    return <SettingsLoadIssue error={result.error} />;
  }

  return <SettingsStoreSection initialStore={result.store} />;
}
