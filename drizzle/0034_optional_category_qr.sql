-- Preserve the previous behavior for imports and older clients. Never backfill
-- QR codes or reactivate a code that an administrator has deleted.
ALTER TABLE categories ADD COLUMN generate_claim_qr INTEGER NOT NULL DEFAULT 1 CHECK(generate_claim_qr IN (0,1));
--> statement-breakpoint
DROP TRIGGER create_category_claim_qr;
--> statement-breakpoint
CREATE TRIGGER create_category_claim_qr AFTER INSERT ON categories
WHEN NEW.active=1 AND NEW.generate_claim_qr=1
BEGIN
  INSERT INTO claim_qrs(code,name,target,warehouse_id) VALUES (NEW.code,NEW.name,NEW.code,NEW.warehouse_id);
END;
--> statement-breakpoint
CREATE TRIGGER enable_category_claim_qr AFTER UPDATE OF generate_claim_qr ON categories
WHEN OLD.generate_claim_qr=0 AND NEW.generate_claim_qr=1 AND NEW.active=1
BEGIN
  INSERT INTO claim_qrs(code,name,target,warehouse_id) VALUES (NEW.code,NEW.name,NEW.code,NEW.warehouse_id);
END;
--> statement-breakpoint
-- Assign the existing category's warehouse only for unbound category codes.
UPDATE claim_qrs SET warehouse_id=(SELECT warehouse_id FROM categories WHERE categories.code=claim_qrs.code)
WHERE warehouse_id IS NULL AND code=target AND deleted=0 AND EXISTS (
 SELECT 1 FROM categories c JOIN warehouses w ON w.id=c.warehouse_id WHERE c.code=claim_qrs.code AND c.active=1 AND w.active=1
);
