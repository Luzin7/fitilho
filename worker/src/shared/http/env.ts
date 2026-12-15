export type Env = {
  Bindings: {
    DB: D1Database;
    APP_BASE_URL: string;
    FEATURE_BILLING_ENABLED: string;
    BILLING_WEBHOOK_SECRET?: string;
    GOOGLE_CLIENT_ID?: string;
    GOOGLE_CLIENT_SECRET?: string;
    VAPID_PUBLIC_KEY?: string;
    VAPID_PRIVATE_KEY?: string;
    VAPID_SUBJECT?: string;
  };
  Variables: { userId: string };
};
