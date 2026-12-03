const DEFAULT_POWER_APPS_APP_URL =
  "https://apps.powerapps.com/play/e/c3e38cf7-73d8-e320-a581-ac4d5ad39849/app/4a115159-a597-4643-b4f9-cf35a290ae77?tenantId=ea2f74fd-96e6-4ded-bd21-27261b3a297d&hint=53e38a8a-a5e3-48a5-a426-96ee9bea015d";

/** Builds a role-neutral deep link to the published Power Apps code app. */
export function getDossierActionUrl(folderId: string): string {
  const configuredAppUrl = import.meta.env.VITE_POWER_APPS_APP_URL?.trim();
  // Never build a mail link from window.location: code apps run under runtimeproxy,
  // which bypasses the Power Apps player and cannot initialize the host context.
  const appUrl = configuredAppUrl || DEFAULT_POWER_APPS_APP_URL;
  const link = new URL(appUrl.replace(/#.*$/, ""));
  link.searchParams.set("dossierId", folderId);

  return link.toString();
}
