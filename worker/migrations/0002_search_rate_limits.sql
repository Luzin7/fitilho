CREATE TABLE IF NOT EXISTS search_rate_limits (client_hash TEXT NOT NULL, minute INTEGER NOT NULL, requests INTEGER NOT NULL, PRIMARY KEY(client_hash,minute));
CREATE INDEX IF NOT EXISTS idx_search_rate_minute ON search_rate_limits(minute);
