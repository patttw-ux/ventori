import { SettingsLoadIssue } from "@/components/settings/settings-load-issue";
import { SettingsAppearanceSection } from "@/components/settings/sections/settings-appearance-section";
import { loadStoreForUser } from "@/lib/settings/load-store-for-user";
import { withStoreFieldDefaults } from "@/lib/settings/store-field-defaults";

export default async function SettingsAppearancePage() {
  const result = await loadStoreForUser();
  if (!result.ok) {
    return <SettingsLoadIssue error={result.error} />;
  }

  const s = withStoreFieldDefaults(result.store);
  const key = `${s.id}-${s.date_format}`;

  return <SettingsAppearanceSection key={key} initialStore={result.store} />;
}
