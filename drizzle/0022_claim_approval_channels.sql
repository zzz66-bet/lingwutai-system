ALTER TABLE desktop_claim_requests ADD COLUMN pickup_qr_code TEXT;
--> statement-breakpoint
ALTER TABLE desktop_claim_requests ADD COLUMN pickup_qr_target TEXT;
--> statement-breakpoint
DROP TRIGGER approve_desktop_claim;
--> statement-breakpoint
CREATE TRIGGER approve_desktop_claim AFTER UPDATE OF status ON desktop_claim_requests
WHEN OLD.status='pending' AND NEW.status='approved'
BEGIN
  SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM warehouses WHERE id=NEW.warehouse_id AND active=1)
    THEN RAISE(ABORT,'WAREHOUSE_ARCHIVED') END;
  SELECT CASE WHEN NEW.pickup_qr_code IS NOT NULL AND (
    COALESCE((SELECT target FROM claim_qrs WHERE code=NEW.pickup_qr_code),NEW.pickup_qr_code)<>NEW.pickup_qr_target
    OR (NEW.pickup_qr_target='custom-items' AND EXISTS(
      SELECT 1 FROM json_each(NEW.lines) j WHERE NOT EXISTS(
        SELECT 1 FROM claim_qrs q, json_each(q.item_ids) allowed
        WHERE q.code=NEW.pickup_qr_code AND allowed.value=json_extract(j.value,'$.itemId')
        AND json_extract(j.value,'$.quantity')<=COALESCE(
          json_extract(q.item_quantities,'$."'||allowed.value||'"'),100)
      )
    ))
  ) THEN RAISE(ABORT,'QR_CHANGED') END;
  SELECT CASE WHEN NEW.category_code NOT IN ('welcome-kit','custom-items') AND EXISTS(
      SELECT 1 FROM json_each(NEW.lines) j WHERE NOT EXISTS (
        SELECT 1 FROM items i JOIN subcategories s ON s.id=i.subcategory_id JOIN categories c ON c.id=s.category_id
        WHERE i.id=json_extract(j.value,'$.itemId') AND c.code=NEW.category_code
      )
    ) THEN RAISE(ABORT,'ITEM_CLAIM_DENIED') END;
  SELECT CASE WHEN NEW.location_id IS NOT NULL AND EXISTS(
      SELECT 1 FROM json_each(NEW.lines) j WHERE NOT EXISTS (
        SELECT 1 FROM warehouse_pickup_items p WHERE p.location_id=NEW.location_id
          AND p.warehouse_id=NEW.warehouse_id AND p.item_id=json_extract(j.value,'$.itemId')
      )
    ) THEN RAISE(ABORT,'QR_LOCATION_ITEM') END;
  INSERT INTO claims(user_id,user_name,department_id,department_name,item_id,quantity,note,request_key,warehouse_id,warehouse_name,
    warehouse_address,warehouse_location,pickup_qr_code,pickup_location_id)
    SELECT NEW.user_id,NEW.user_name,NEW.department_id,NEW.department_name,json_extract(j.value,'$.itemId'),json_extract(j.value,'$.quantity'),
      NEW.note,(CASE WHEN NEW.category_code='welcome-kit' AND NEW.pickup_qr_target IS NOT 'custom-items'
        THEN 'welcome:' ELSE 'custom:' END)||'desktop-'||NEW.id||':'||j.key,
      w.id,w.name,w.address,l.name,NEW.pickup_qr_code,NEW.location_id
    FROM json_each(NEW.lines) j JOIN warehouses w ON w.id=NEW.warehouse_id LEFT JOIN warehouse_locations l ON l.id=NEW.location_id;
END;
