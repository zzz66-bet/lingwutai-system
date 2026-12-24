ALTER TABLE claim_qrs ADD COLUMN item_quantities TEXT NOT NULL DEFAULT '{}';
--> statement-breakpoint
CREATE TRIGGER validate_custom_qr_quantities BEFORE INSERT ON qr_claim_batches
WHEN NOT EXISTS (
  SELECT 1 FROM qr_claim_batches WHERE user_id=NEW.user_id AND request_key=NEW.request_key
)
BEGIN
  SELECT CASE WHEN EXISTS (
    SELECT 1 FROM json_each(NEW.lines) line
    JOIN claim_qrs qr ON qr.code=NEW.qr_code
    JOIN json_each(qr.item_quantities) configured
      ON configured.key=CAST(json_extract(line.value,'$.itemId') AS TEXT)
    WHERE json_extract(line.value,'$.quantity')>configured.value
  ) THEN RAISE(ABORT,'QR_QUANTITY_LIMIT') END;
END;
