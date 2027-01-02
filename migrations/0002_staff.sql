-- People who can open /admin. They log in separately from customers
CREATE TABLE IF NOT EXISTS staff (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, role TEXT NOT NULL, password TEXT NOT NULL, created_at INTEGER NOT NULL, seen_at INTEGER);
CREATE TABLE IF NOT EXISTS staff_sessions (hash TEXT PRIMARY KEY, staff_id TEXT NOT NULL REFERENCES staff(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS invites (hash TEXT PRIMARY KEY, role TEXT NOT NULL, staff_id TEXT REFERENCES staff(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
