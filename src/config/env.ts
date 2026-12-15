export function apiBaseUrl(): string {
  return (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
}
export function isApiEnabled(): boolean {
  return Boolean(apiBaseUrl());
}
export function isBillingEnabled(): boolean {
  return import.meta.env.VITE_BILLING_ENABLED === "true";
}
export function getPublicAppUrl(): string {
  return (
    import.meta.env.VITE_PUBLIC_APP_URL ||
    (typeof location === "undefined" ? "" : location.origin)
  );
}

export function isProduction(): boolean {
  return import.meta.env.PROD;
}
