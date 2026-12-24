ALTER TABLE items ADD COLUMN storage_location TEXT;
--> statement-breakpoint
ALTER TABLE replenishments ADD COLUMN storage_location TEXT;
--> statement-breakpoint
CREATE TRIGGER record_item_storage_location AFTER UPDATE OF status ON replenishments
WHEN OLD.status IN ('draft','ordered') AND NEW.status='completed' AND NEW.storage_location IS NOT NULL
BEGIN
  UPDATE items SET storage_location=NEW.storage_location WHERE id=NEW.item_id;
END;
