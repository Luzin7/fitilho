PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON push_subscriptions(user_id, updated_at DESC);
CREATE TABLE IF NOT EXISTS push_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  club_notes INTEGER NOT NULL DEFAULT 1 CHECK(club_notes IN (0, 1)),
  note_reactions INTEGER NOT NULL DEFAULT 1 CHECK(note_reactions IN (0, 1)),
  member_joined INTEGER NOT NULL DEFAULT 1 CHECK(member_joined IN (0, 1)),
  book_promoted INTEGER NOT NULL DEFAULT 1 CHECK(book_promoted IN (0, 1)),
  updated_at TEXT NOT NULL
);
