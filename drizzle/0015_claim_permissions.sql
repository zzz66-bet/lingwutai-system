ALTER TABLE items ADD COLUMN claim_access TEXT NOT NULL DEFAULT 'open' CHECK(claim_access IN ('open','restricted','paused'));
--> statement-breakpoint
ALTER TABLE items ADD COLUMN claim_user_ids TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(claim_user_ids) AND json_type(claim_user_ids)='array');
--> statement-breakpoint
CREATE VIEW item_claim_recipients AS
  SELECT id AS item_id,NULL AS user_id FROM items WHERE claim_access='open'
  UNION ALL
  SELECT i.id,j.value FROM items i,json_each(i.claim_user_ids) j WHERE i.claim_access='restricted';
--> statement-breakpoint
CREATE TRIGGER validate_item_claim_access BEFORE INSERT ON claims
WHEN NEW.status='completed'
  AND NOT EXISTS(SELECT 1 FROM claims WHERE user_id=NEW.user_id AND request_key=NEW.request_key)
  AND NOT EXISTS(SELECT 1 FROM item_claim_recipients WHERE item_id=NEW.item_id AND (user_id IS NULL OR user_id=NEW.user_id))
BEGIN
  SELECT RAISE(ABORT,'ITEM_CLAIM_DENIED');
END;
--> statement-breakpoint
CREATE TABLE welcome_kit_grant_history (
  id INTEGER PRIMARY KEY,
  user_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK(action IN ('grant','revoke')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
INSERT INTO welcome_kit_grant_history(user_id,actor_id,action,created_at)
SELECT user_id,granted_by,'grant',granted_at FROM welcome_kit_executives;
