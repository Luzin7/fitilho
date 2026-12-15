export const SESSION_COOKIE = 'fitilho_session';
export const OAUTH_STATE_COOKIE = 'fitilho_oauth_state';
export const SESSION_INSERT_SQL = 'INSERT INTO sessions (id_hash,user_id,expires_at,last_seen_at,created_at) VALUES (?,?,?,?,?)';
