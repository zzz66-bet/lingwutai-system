INSERT OR IGNORE INTO claim_qrs(code,name,target)
SELECT code,name,code FROM categories WHERE active=1;
--> statement-breakpoint
CREATE TRIGGER create_category_claim_qr AFTER INSERT ON categories
WHEN NEW.active=1
BEGIN
  INSERT OR IGNORE INTO claim_qrs(code,name,target) VALUES (NEW.code,NEW.name,NEW.code);
END;
--> statement-breakpoint
CREATE TRIGGER archive_category_claim_qrs AFTER UPDATE OF active ON categories
WHEN OLD.active=1 AND NEW.active=0
BEGIN
  UPDATE claim_qrs SET deleted=1 WHERE code=OLD.code OR target=OLD.code;
END;
--> statement-breakpoint
CREATE TRIGGER rename_category_claim_qr AFTER UPDATE OF name ON categories
WHEN OLD.name<>NEW.name
BEGIN
  UPDATE claim_qrs SET name=NEW.name WHERE code=NEW.code AND name=OLD.name;
END;
--> statement-breakpoint
ALTER TABLE warehouses ADD COLUMN active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1));
--> statement-breakpoint
DROP VIEW warehouse_inventory;
--> statement-breakpoint
CREATE VIEW warehouse_inventory AS
SELECT w.id AS warehouse_id,i.id AS item_id,
  CASE WHEN w.id=1 THEN i.stock-COALESCE((SELECT SUM(quantity) FROM warehouse_stock WHERE item_id=i.id),0)
    ELSE COALESCE(ws.quantity,0) END AS quantity
FROM warehouses w CROSS JOIN items i LEFT JOIN warehouse_stock ws ON ws.warehouse_id=w.id AND ws.item_id=i.id
WHERE w.active=1;
--> statement-breakpoint
CREATE TRIGGER protect_archived_warehouse_transfers BEFORE INSERT ON warehouse_transfers
WHEN (SELECT COUNT(*) FROM warehouses WHERE id IN (NEW.source_id,NEW.destination_id) AND active=1)<>2
BEGIN
  SELECT RAISE(ABORT,'WAREHOUSE_STOCK');
END;
--> statement-breakpoint
CREATE TRIGGER restrict_qr_warehouse_insert BEFORE INSERT ON claim_qrs
WHEN NEW.deleted=0 AND NEW.warehouse_id IS NOT NULL
  AND NOT EXISTS(SELECT 1 FROM warehouses WHERE id=NEW.warehouse_id AND active=1)
BEGIN
  SELECT RAISE(ABORT,'WAREHOUSE_ARCHIVED');
END;
--> statement-breakpoint
CREATE TRIGGER restrict_qr_warehouse_update BEFORE UPDATE OF deleted,warehouse_id ON claim_qrs
WHEN NEW.deleted=0 AND NEW.warehouse_id IS NOT NULL
  AND NOT EXISTS(SELECT 1 FROM warehouses WHERE id=NEW.warehouse_id AND active=1)
BEGIN
  SELECT RAISE(ABORT,'WAREHOUSE_ARCHIVED');
END;
--> statement-breakpoint
CREATE TABLE warehouse_transfer_batches (
  request_key TEXT PRIMARY KEY NOT NULL,
  source_id INTEGER NOT NULL REFERENCES warehouses(id),
  destination_id INTEGER NOT NULL REFERENCES warehouses(id),
  actor_id TEXT NOT NULL,
  lines TEXT NOT NULL,
  CHECK(source_id<>destination_id)
);
--> statement-breakpoint
CREATE TRIGGER validate_canonical_category_pickup BEFORE INSERT ON claims
WHEN NEW.pickup_qr_code IS NOT NULL
  AND NOT EXISTS(SELECT 1 FROM claims WHERE user_id=NEW.user_id AND request_key=NEW.request_key)
  AND EXISTS(SELECT 1 FROM categories WHERE code=NEW.pickup_qr_code AND (active=0 OR employee_visible=0))
BEGIN
  SELECT RAISE(ABORT,'QR_CHANGED');
END;
--> statement-breakpoint
CREATE TRIGGER record_warehouse_transfer_batch AFTER INSERT ON warehouse_transfer_batches
BEGIN
  INSERT INTO warehouse_transfers(item_id,source_id,destination_id,quantity,actor_id,request_key)
    SELECT json_extract(j.value,'$.itemId'),NEW.source_id,NEW.destination_id,json_extract(j.value,'$.quantity'),
      NEW.actor_id,'batch:'||NEW.request_key||':'||j.key FROM json_each(NEW.lines) j;
END;
