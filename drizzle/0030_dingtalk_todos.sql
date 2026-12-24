CREATE TABLE dingtalk_todos (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('toolkit','review')),
  business_key TEXT NOT NULL,
  user_id TEXT NOT NULL,
  source_id TEXT NOT NULL UNIQUE DEFAULT (lower(hex(randomblob(16)))),
  union_id TEXT,
  task_id TEXT,
  done INTEGER NOT NULL DEFAULT 0 CHECK(done IN (0,1)),
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  UNIQUE(kind,business_key,user_id)
);
--> statement-breakpoint
CREATE INDEX dingtalk_todos_due ON dingtalk_todos(next_attempt_at,id) WHERE done=0;
