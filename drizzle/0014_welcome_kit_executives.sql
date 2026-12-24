CREATE TABLE welcome_kit_executives (
  user_id TEXT PRIMARY KEY NOT NULL,
  granted_by TEXT NOT NULL,
  granted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
