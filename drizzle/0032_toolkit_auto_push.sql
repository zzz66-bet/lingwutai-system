CREATE TABLE toolkit_push_settings (
  id INTEGER PRIMARY KEY CHECK(id=1),
  auto_push INTEGER NOT NULL DEFAULT 0 CHECK(auto_push IN (0,1))
);
--> statement-breakpoint
INSERT INTO toolkit_push_settings(id) VALUES (1);
