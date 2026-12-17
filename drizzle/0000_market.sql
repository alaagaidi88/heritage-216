
CREATE TABLE shops (owner TEXT PRIMARY KEY, name TEXT NOT NULL, region TEXT NOT NULL, address TEXT NOT NULL, UNIQUE(name,region));
CREATE TABLE products (id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES shops(owner), title TEXT NOT NULL, category TEXT NOT NULL, description TEXT NOT NULL, buy REAL NOT NULL, rent REAL NOT NULL, image TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE requests (id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES products(id), type TEXT NOT NULL CHECK(type IN ('buy','rent','visit')), name TEXT NOT NULL, phone TEXT NOT NULL, start_date TEXT NOT NULL, end_date TEXT NOT NULL, slot TEXT NOT NULL, address TEXT NOT NULL, note TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX requests_schedule ON requests(product_id,type,status,start_date,end_date,slot);
CREATE INDEX products_owner ON products(owner);
