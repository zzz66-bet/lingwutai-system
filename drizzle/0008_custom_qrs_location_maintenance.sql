ALTER TABLE claim_qrs ADD COLUMN item_ids TEXT NOT NULL DEFAULT '[]';
--> statement-breakpoint
ALTER TABLE claim_qrs ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE qr_claim_batches (
  user_id TEXT NOT NULL REFERENCES users(user_id),
  request_key TEXT NOT NULL,
  qr_code TEXT NOT NULL,
  lines TEXT NOT NULL,
  PRIMARY KEY(user_id,request_key)
);
--> statement-breakpoint
CREATE TRIGGER record_custom_qr_claim AFTER INSERT ON qr_claim_batches
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM claim_qrs WHERE code=NEW.qr_code AND deleted=0 AND target='custom-items'
  ) THEN RAISE(ABORT,'QR_CHANGED') END;
  SELECT CASE WHEN EXISTS (
    SELECT 1 FROM json_each(NEW.lines) line
    WHERE NOT EXISTS (
      SELECT 1 FROM claim_qrs q, json_each(q.item_ids) allowed
      WHERE q.code=NEW.qr_code AND allowed.value=json_extract(line.value,'$.itemId')
    )
  ) THEN RAISE(ABORT,'QR_CHANGED') END;
  INSERT INTO claims(user_id,user_name,department_id,department_name,item_id,quantity,note,request_key,warehouse_id,warehouse_name,warehouse_address)
    SELECT u.user_id,u.name,u.department_id,u.department_name,json_extract(line.value,'$.itemId'),json_extract(line.value,'$.quantity'),
      q.name,'custom:'||NEW.request_key||':'||line.key,w.id,w.name,w.address
    FROM users u JOIN claim_qrs q ON q.code=NEW.qr_code
    JOIN warehouses w ON w.id=COALESCE(q.warehouse_id,1) JOIN json_each(NEW.lines) line
    WHERE u.user_id=NEW.user_id;
END;
--> statement-breakpoint
DELETE FROM item_warehouse_locations
WHERE warehouse_id=1 AND NOT EXISTS (
  SELECT 1 FROM items i JOIN warehouse_locations l ON l.id=item_warehouse_locations.location_id
  WHERE i.id=item_warehouse_locations.item_id AND i.storage_location=l.name
);
--> statement-breakpoint
CREATE TRIGGER clear_obsolete_primary_location AFTER UPDATE OF storage_location ON items
WHEN NEW.storage_location IS NOT OLD.storage_location
BEGIN
  DELETE FROM item_warehouse_locations WHERE warehouse_id=1 AND item_id=NEW.id AND NOT EXISTS (
    SELECT 1 FROM warehouse_locations WHERE id=item_warehouse_locations.location_id AND name=NEW.storage_location
  );
END;
--> statement-breakpoint
CREATE TRIGGER rename_primary_location AFTER UPDATE OF name ON warehouse_locations
WHEN NEW.warehouse_id=1 AND NEW.name<>OLD.name
BEGIN
  UPDATE items SET storage_location=NEW.name,updated_at=CURRENT_TIMESTAMP WHERE storage_location=OLD.name;
END;
--> statement-breakpoint
CREATE TRIGGER protect_location_in_use BEFORE DELETE ON warehouse_locations
WHEN EXISTS (SELECT 1 FROM item_warehouse_locations WHERE location_id=OLD.id)
OR (OLD.warehouse_id=1 AND EXISTS (SELECT 1 FROM items WHERE storage_location=OLD.name))
BEGIN
  SELECT RAISE(ABORT,'LOCATION_IN_USE');
END;
