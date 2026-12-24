ALTER TABLE directory_members ADD COLUMN hired_at INTEGER;
--> statement-breakpoint
CREATE TABLE onboarding_invites (
  user_id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  sent_by TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('sending','sent','failed')),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
