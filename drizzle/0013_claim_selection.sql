CREATE TABLE welcome_kit_redemptions (
  user_id TEXT PRIMARY KEY,
  request_key TEXT NOT NULL
);
--> statement-breakpoint
CREATE TRIGGER reject_repeat_welcome_kit BEFORE INSERT ON welcome_kit_redemptions
WHEN EXISTS (
  SELECT 1 FROM welcome_kit_redemptions WHERE user_id=NEW.user_id AND request_key<>NEW.request_key
)
BEGIN
  SELECT RAISE(ABORT,'KIT_ALREADY_CLAIMED');
END;
--> statement-breakpoint
CREATE TRIGGER require_complete_welcome_kit BEFORE INSERT ON qr_claim_batches
WHEN NEW.qr_code='welcome-kit'
  AND NOT EXISTS (SELECT 1 FROM qr_claim_batches WHERE user_id=NEW.user_id AND request_key=NEW.request_key)
  AND EXISTS (
    SELECT 1 FROM welcome_kit_redemptions WHERE user_id=NEW.user_id AND request_key='custom:'||NEW.request_key
  )
  AND EXISTS (
    SELECT 1 FROM claim_qrs q WHERE q.code=NEW.qr_code
      AND json_array_length(NEW.lines)<>json_array_length(q.item_ids)
  )
BEGIN
  SELECT RAISE(ABORT,'KIT_INCOMPLETE');
END;
--> statement-breakpoint
CREATE TABLE category_claim_batches (
  user_id TEXT NOT NULL,
  request_key TEXT NOT NULL,
  payload TEXT NOT NULL,
  PRIMARY KEY(user_id,request_key)
);
--> statement-breakpoint
CREATE TRIGGER validate_category_claim_qr BEFORE INSERT ON claims
WHEN NEW.request_key LIKE 'category:%'
  AND NOT EXISTS (
    SELECT 1 FROM items i JOIN subcategories s ON s.id=i.subcategory_id
    JOIN categories c ON c.id=s.category_id
    LEFT JOIN claim_qrs q ON q.code=NEW.pickup_qr_code
    WHERE i.id=NEW.item_id AND COALESCE(q.target,NEW.pickup_qr_code)=c.code
  )
BEGIN
  SELECT RAISE(ABORT,'QR_CHANGED');
END;
--> statement-breakpoint
CREATE TRIGGER validate_welcome_kit_qr BEFORE INSERT ON claims
WHEN NEW.request_key LIKE 'welcome:%'
  AND EXISTS (SELECT 1 FROM claim_qrs WHERE code=NEW.pickup_qr_code AND target<>'welcome-kit')
  AND NOT EXISTS (SELECT 1 FROM claims WHERE user_id=NEW.user_id AND request_key=NEW.request_key)
BEGIN
  SELECT RAISE(ABORT,'QR_CHANGED');
END;
