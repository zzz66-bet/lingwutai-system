ALTER TABLE users ADD COLUMN work_place TEXT;
--> statement-breakpoint
ALTER TABLE directory_members ADD COLUMN work_place TEXT;
--> statement-breakpoint
CREATE TABLE toolkit_region_assignments (
  user_id TEXT PRIMARY KEY,
  region TEXT NOT NULL CHECK(region IN ('xiamen','chengdu','beijing'))
);
--> statement-breakpoint
CREATE TABLE regional_system_owner (
  id INTEGER PRIMARY KEY CHECK(id=1),
  user_id TEXT NOT NULL
);
--> statement-breakpoint
INSERT INTO regional_system_owner(id,user_id)
SELECT 1,MIN(user_id) FROM app_admins HAVING COUNT(*)=1;
