-- What the website sent, to whom and whether it worked. Never the contents, because some hold private links
CREATE TABLE IF NOT EXISTS emails (id TEXT PRIMARY KEY, at INTEGER NOT NULL, person TEXT NOT NULL, address TEXT NOT NULL, subject TEXT NOT NULL, ok INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS emails_person ON emails(person, at);
CREATE INDEX IF NOT EXISTS emails_at ON emails(at);
