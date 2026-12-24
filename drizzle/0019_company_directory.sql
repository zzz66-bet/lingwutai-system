CREATE TABLE directory_departments (
  id TEXT PRIMARY KEY NOT NULL,
  parent_id TEXT,
  name TEXT NOT NULL,
  depth INTEGER NOT NULL,
  sort_order INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE directory_members (
  user_id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  is_admin INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE directory_memberships (
  user_id TEXT NOT NULL REFERENCES directory_members(user_id),
  department_id TEXT NOT NULL REFERENCES directory_departments(id),
  PRIMARY KEY(user_id,department_id)
);
--> statement-breakpoint
CREATE INDEX directory_memberships_department ON directory_memberships(department_id,user_id);
--> statement-breakpoint
CREATE INDEX directory_departments_parent ON directory_departments(parent_id);
--> statement-breakpoint
CREATE TABLE directory_sync (
  id INTEGER PRIMARY KEY CHECK(id=1),
  synced_at TEXT,
  whole_company INTEGER NOT NULL DEFAULT 0 CHECK(whole_company IN (0,1)),
  last_error TEXT
);
--> statement-breakpoint
INSERT INTO directory_sync(id) VALUES (1);
