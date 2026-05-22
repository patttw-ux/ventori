import { SettingsLoadIssue } from "@/components/settings/settings-load-issue";
import { SettingsNotificationsSection } from "@/components/settings/sections/settings-notifications-section";
import { loadStoreForUser } from "@/lib/settings/load-store-for-user";
import { withStoreFieldDefaults } from "@/lib/settings/store-field-defaults";

export default async function SettingsNotificationsPage() {
  const result = await loadStoreForUser();
  if (!result.ok) {
    return <SettingsLoadIssue error={result.error} />;
  }

  const s = withStoreFieldDefaults(result.store);
  const rerenderKey = `${s.id}-${s.notification_digest}-${String(s.notification_low_stock)}-${String(s.notification_po_reminders)}`;

  return <SettingsNotificationsSection key={rerenderKey} initialStore={result.store} />;
}
