PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS reading_progress_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  solo_reading_id TEXT REFERENCES solo_readings(id) ON DELETE SET NULL,
  local_date TEXT NOT NULL CHECK(length(local_date) = 10),
  from_page INTEGER NOT NULL CHECK(from_page >= 0),
  to_page INTEGER NOT NULL CHECK(to_page >= 0),
  pages_delta INTEGER NOT NULL,
  recorded_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_progress_logs_user_date ON reading_progress_logs(user_id, local_date DESC, recorded_at ASC);
CREATE INDEX IF NOT EXISTS idx_progress_logs_reading ON reading_progress_logs(solo_reading_id);
CREATE TABLE IF NOT EXISTS reading_goals (
  user_id TEXT NOT NULL REFERENCES users(id),
  year INTEGER NOT NULL CHECK(year BETWEEN 2000 AND 2100),
  target_books INTEGER CHECK(target_books IS NULL OR (target_books >= 1 AND target_books <= 1000)),
  target_pages INTEGER CHECK(target_pages IS NULL OR (target_pages >= 1 AND target_pages <= 500000)),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, year)
);
CREATE TABLE IF NOT EXISTS club_progress_events (
  id TEXT PRIMARY KEY,
  club_id TEXT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id),
  book_id TEXT NOT NULL REFERENCES books(id),
  page INTEGER NOT NULL CHECK(page >= 1),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_club_progress_pulse ON club_progress_events(club_id, book_id, created_at DESC);
CREATE TABLE IF NOT EXISTS reading_checkin_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  solo_reading_id TEXT REFERENCES solo_readings(id) ON DELETE SET NULL,
  note_id TEXT,
  operation_id TEXT NOT NULL
);
