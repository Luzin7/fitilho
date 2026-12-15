export type PushPreferences = {
  clubNotes: boolean;
  noteReactions: boolean;
  memberJoined: boolean;
  bookPromoted: boolean;
};

export type PushPreferencesResponse = {
  enabled: boolean;
  activeDevices: number;
  preferences: PushPreferences;
};

export type PushResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      reason: "unauthorized" | "network_error" | "subscription_missing";
    };
