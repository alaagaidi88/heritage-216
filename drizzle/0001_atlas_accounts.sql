
ALTER TABLE products ADD COLUMN moderation TEXT NOT NULL DEFAULT 'published';
ALTER TABLE products ADD COLUMN audience TEXT NOT NULL DEFAULT '';
ALTER TABLE requests ADD COLUMN client_owner TEXT;
CREATE INDEX request_client ON requests(client_owner,created_at);
CREATE TABLE clients (owner TEXT PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE administrators (singleton INTEGER PRIMARY KEY CHECK(singleton=1), owner TEXT NOT NULL UNIQUE);
CREATE TABLE articles (id TEXT PRIMARY KEY, title TEXT NOT NULL, lead TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
