ALTER TABLE toolkit_push_settings ADD COLUMN proxy_only INTEGER NOT NULL DEFAULT 1 CHECK(proxy_only IN (0,1));
ALTER TABLE replenishments ADD COLUMN manual_receipt_key TEXT;
CREATE UNIQUE INDEX replenishments_manual_receipt_item ON replenishments(manual_receipt_key,item_id) WHERE manual_receipt_key IS NOT NULL;
CREATE TABLE intake_reversals (
  replenishment_id INTEGER PRIMARY KEY REFERENCES replenishments(id),
  actor_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TRIGGER intake_reversal_stock AFTER INSERT ON intake_reversals
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM replenishments r JOIN available_warehouse_inventory w
      ON w.warehouse_id=r.warehouse_id AND w.item_id=r.item_id
    JOIN warehouses k ON k.id=r.warehouse_id AND k.active=1
    WHERE r.id=NEW.replenishment_id AND r.status='completed' AND w.available>=r.quantity
  ) THEN RAISE(ABORT,'RECEIPT_STOCK') END;
  INSERT INTO warehouse_stock_adjustments(warehouse_id,item_id,before_quantity,after_quantity,reason,actor_id)
    SELECT r.warehouse_id,r.item_id,w.quantity,w.quantity-r.quantity,
      '入库冲销 RK-'||r.id||' · '||NEW.reason,NEW.actor_id
    FROM replenishments r JOIN available_warehouse_inventory w ON w.warehouse_id=r.warehouse_id AND w.item_id=r.item_id
    WHERE r.id=NEW.replenishment_id;
END;
UPDATE toolkit_push_settings SET auto_push=0;
ALTER TABLE desktop_claim_requests ADD COLUMN toolkit_batch_key TEXT;
ALTER TABLE desktop_claim_requests ADD COLUMN toolkit_proxy_name TEXT;
CREATE INDEX desktop_claim_toolkit_batch ON desktop_claim_requests(toolkit_batch_key,id) WHERE toolkit_batch_key IS NOT NULL;
CREATE TRIGGER guard_toolkit_proxy_duplicate BEFORE INSERT ON desktop_claim_requests
WHEN NEW.toolkit_batch_key IS NOT NULL AND (
  EXISTS(SELECT 1 FROM welcome_kit_redemptions WHERE user_id=NEW.user_id)
  OR EXISTS(SELECT 1 FROM desktop_claim_requests WHERE user_id=NEW.user_id AND status='pending' AND category_code='welcome-kit')
  OR EXISTS(SELECT 1 FROM claims WHERE user_id=NEW.user_id AND status IN ('completed','deleted')
    AND (pickup_qr_code='welcome-kit' OR request_key LIKE 'welcome:%'))
)
BEGIN
  SELECT RAISE(ABORT,'KIT_PENDING');
END;
