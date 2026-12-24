DROP TRIGGER validate_qr_pickup;
--> statement-breakpoint
CREATE TRIGGER validate_qr_pickup BEFORE INSERT ON claims
WHEN NEW.pickup_qr_code IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM claims WHERE user_id=NEW.user_id AND request_key=NEW.request_key)
BEGIN
  SELECT CASE WHEN EXISTS (
    SELECT 1 FROM claim_qrs q WHERE q.code=NEW.pickup_qr_code AND
      (q.deleted=1 OR COALESCE(q.warehouse_id,1) IS NOT NEW.warehouse_id OR
        (NEW.pickup_location_id IS NOT NULL AND q.location_id IS NOT NEW.pickup_location_id))
  ) THEN RAISE(ABORT,'QR_CHANGED') END;
  SELECT CASE WHEN NEW.pickup_location_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM warehouse_pickup_items p JOIN warehouse_locations l ON l.id=p.location_id
    WHERE p.location_id=NEW.pickup_location_id AND p.warehouse_id=NEW.warehouse_id AND
      p.item_id=NEW.item_id AND l.name=NEW.warehouse_location
  ) THEN RAISE(ABORT,'QR_LOCATION_ITEM') END;
END;
