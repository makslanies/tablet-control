CREATE TABLE IF NOT EXISTS web_access (digest TEXT PRIMARY KEY, admin TEXT NOT NULL, kind TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS access_expiry ON web_access(expires);
