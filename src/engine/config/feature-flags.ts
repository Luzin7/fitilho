export function isBillingEnabled(): boolean {
  return import.meta.env.VITE_BILLING_ENABLED === "true";
}
export function getPublicAppUrl(): string {
  return (
    import.meta.env.VITE_PUBLIC_APP_URL ||
    (typeof location === "undefined" ? "" : location.origin)
  );
}
