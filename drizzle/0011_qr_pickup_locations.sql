ALTER TABLE claim_qrs ADD COLUMN location_id INTEGER REFERENCES warehouse_locations(id);
--> statement-breakpoint
ALTER TABLE claims ADD COLUMN warehouse_location TEXT;
--> statement-breakpoint
ALTER TABLE claims ADD COLUMN pickup_qr_code TEXT;
--> statement-breakpoint
ALTER TABLE claims ADD COLUMN pickup_location_id INTEGER;
--> statement-breakpoint
ALTER TABLE qr_claim_batches ADD COLUMN expected_warehouse_id INTEGER;
--> statement-breakpoint
ALTER TABLE qr_claim_batches ADD COLUMN expected_location_id INTEGER;
--> statement-breakpoint
CREATE VIEW warehouse_pickup_items AS
SELECT l.warehouse_id,l.id AS location_id,i.id AS item_id
FROM warehouse_locations l JOIN items i ON i.storage_location=l.name WHERE l.warehouse_id=1
UNION ALL
SELECT warehouse_id,location_id,item_id FROM item_warehouse_locations WHERE warehouse_id<>1;
--> statement-breakpoint
CREATE TRIGGER validate_qr_pickup BEFORE INSERT ON claims
WHEN NEW.pickup_qr_code IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM claims WHERE user_id=NEW.user_id AND request_key=NEW.request_key)
BEGIN
  SELECT CASE WHEN EXISTS (
    SELECT 1 FROM claim_qrs q WHERE q.code=NEW.pickup_qr_code AND
      (q.deleted=1 OR COALESCE(q.warehouse_id,1) IS NOT NEW.warehouse_id OR q.location_id IS NOT NEW.pickup_location_id)
  ) THEN RAISE(ABORT,'QR_CHANGED') END;
  SELECT CASE WHEN NEW.pickup_location_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM warehouse_pickup_items p JOIN warehouse_locations l ON l.id=p.location_id
    WHERE p.location_id=NEW.pickup_location_id AND p.warehouse_id=NEW.warehouse_id AND
      p.item_id=NEW.item_id AND l.name=NEW.warehouse_location
  ) THEN RAISE(ABORT,'QR_LOCATION_ITEM') END;
END;
--> statement-breakpoint
DROP TRIGGER record_custom_qr_claim;
--> statement-breakpoint
CREATE TRIGGER record_custom_qr_claim AFTER INSERT ON qr_claim_batches
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM claim_qrs q WHERE q.code=NEW.qr_code AND q.deleted=0 AND q.target='custom-items'
      AND (NEW.expected_warehouse_id IS NULL OR COALESCE(q.warehouse_id,1)=NEW.expected_warehouse_id)
      AND q.location_id IS NEW.expected_location_id
  ) THEN RAISE(ABORT,'QR_CHANGED') END;
  SELECT CASE WHEN EXISTS (
    SELECT 1 FROM json_each(NEW.lines) line
    WHERE NOT EXISTS (
      SELECT 1 FROM claim_qrs q, json_each(q.item_ids) allowed
      WHERE q.code=NEW.qr_code AND allowed.value=json_extract(line.value,'$.itemId')
    )
  ) THEN RAISE(ABORT,'QR_CHANGED') END;
  INSERT INTO claims(user_id,user_name,department_id,department_name,item_id,quantity,note,request_key,warehouse_id,warehouse_name,warehouse_address,
    warehouse_location,pickup_qr_code,pickup_location_id)
    SELECT u.user_id,u.name,u.department_id,u.department_name,json_extract(line.value,'$.itemId'),json_extract(line.value,'$.quantity'),
      q.name,'custom:'||NEW.request_key||':'||line.key,w.id,w.name,w.address,l.name,q.code,q.location_id
    FROM users u JOIN claim_qrs q ON q.code=NEW.qr_code
    JOIN warehouses w ON w.id=COALESCE(q.warehouse_id,1)
    LEFT JOIN warehouse_locations l ON l.id=q.location_id AND l.warehouse_id=w.id
    JOIN json_each(NEW.lines) line
    WHERE u.user_id=NEW.user_id;
END;
