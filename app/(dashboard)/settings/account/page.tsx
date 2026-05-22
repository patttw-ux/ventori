import { SettingsLoadIssue } from "@/components/settings/settings-load-issue";
import { SettingsAccountPageSection } from "@/components/settings/sections/settings-account-page-section";
import { loadStoreForUser } from "@/lib/settings/load-store-for-user";

export default async function SettingsAccountPage() {
  const result = await loadStoreForUser();
  if (!result.ok) {
    return <SettingsLoadIssue error={result.error} />;
  }

  return <SettingsAccountPageSection storeId={result.store.id} />;
}
