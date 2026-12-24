CREATE TABLE stock_month_closures (
  month TEXT PRIMARY KEY,
  snapshot TEXT NOT NULL,
  closed_by TEXT NOT NULL,
  closed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE intake_documents (
  receipt_key TEXT PRIMARY KEY,
  business_date TEXT NOT NULL,
  kind TEXT NOT NULL,
  supplier TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  submission TEXT NOT NULL,
  attachment_name TEXT,
  attachment_base64 TEXT
);
CREATE TABLE stock_import_batches (
  id TEXT PRIMARY KEY,
  actor_id TEXT NOT NULL,
  lines TEXT NOT NULL CHECK(json_valid(lines)),
  posted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reversed_at TEXT,
  reversed_by TEXT,
  reversal_reason TEXT
);
ALTER TABLE replenishments ADD COLUMN receipt_snapshot TEXT;
ALTER TABLE replenishments ADD COLUMN unit_price_cents INTEGER CHECK(unit_price_cents>=0);
ALTER TABLE replenishments ADD COLUMN receipt_note TEXT;

CREATE TRIGGER snapshot_receipt BEFORE UPDATE OF status ON replenishments
WHEN OLD.status IN ('draft','ordered') AND NEW.status='completed'
BEGIN
  SELECT CASE WHEN EXISTS(
    SELECT 1 FROM intake_documents d JOIN stock_month_closures m ON m.month=substr(d.business_date,1,7)
    WHERE d.receipt_key=NEW.manual_receipt_key
  ) THEN RAISE(ABORT,'MONTH_CLOSED') END;
  UPDATE replenishments SET receipt_snapshot=(
    SELECT json_object('name',i.name,'sku',i.sku,'unit',i.unit,'category',c.name,'subcategory',s.name,
      'before',w.quantity,'after',w.quantity+NEW.quantity)
    FROM items i JOIN subcategories s ON s.id=i.subcategory_id JOIN categories c ON c.id=s.category_id
    LEFT JOIN warehouse_inventory w ON w.item_id=i.id AND w.warehouse_id=NEW.warehouse_id
    WHERE i.id=NEW.item_id
  ) WHERE id=NEW.id;
END;

CREATE TABLE claim_supplements (
  receipt_key TEXT PRIMARY KEY,
  actor_id TEXT NOT NULL,
  business_at TEXT NOT NULL,
  reason TEXT NOT NULL,
  deduct_stock INTEGER NOT NULL CHECK(deduct_stock IN (0,1)),
  submission TEXT NOT NULL,
  reversed_at TEXT
);
ALTER TABLE claims ADD COLUMN supplement_key TEXT REFERENCES claim_supplements(receipt_key);
CREATE INDEX claims_supplement ON claims(supplement_key);
CREATE TRIGGER prevent_closed_claim_changes BEFORE UPDATE OF quantity,status,warehouse_id ON claims
WHEN EXISTS(SELECT 1 FROM stock_month_closures m WHERE m.month=strftime('%Y-%m',OLD.created_at,'+8 hours'))
  AND (NEW.quantity<>OLD.quantity OR NEW.status<>OLD.status OR NEW.warehouse_id IS NOT OLD.warehouse_id)
BEGIN
  SELECT RAISE(ABORT,'MONTH_CLOSED');
END;

DROP TRIGGER allocate_claim_warehouse;
CREATE TRIGGER allocate_claim_warehouse BEFORE INSERT ON claims
WHEN NEW.status='completed' AND NOT EXISTS(SELECT 1 FROM claims WHERE user_id=NEW.user_id AND request_key=NEW.request_key)
  AND COALESCE((SELECT deduct_stock FROM claim_supplements WHERE receipt_key=NEW.supplement_key),1)=1
BEGIN
  SELECT CASE WHEN NOT EXISTS(
    SELECT 1 FROM available_warehouse_inventory
    WHERE warehouse_id=COALESCE(NEW.warehouse_id,1) AND item_id=NEW.item_id AND quantity>=NEW.quantity
      AND (NEW.supplement_key IS NULL OR available>=NEW.quantity)
  ) THEN RAISE(ABORT,'INSUFFICIENT_STOCK') END;
  UPDATE warehouse_stock SET quantity=quantity-NEW.quantity WHERE warehouse_id=NEW.warehouse_id AND item_id=NEW.item_id;
END;

DROP TRIGGER claim_stock_after_create;
CREATE TRIGGER claim_stock_after_create AFTER INSERT ON claims
BEGIN
  SELECT CASE WHEN EXISTS(
    SELECT 1 FROM claim_supplements s JOIN stock_month_closures m ON m.month=substr(s.business_at,1,7)
    WHERE s.receipt_key=NEW.supplement_key
  ) THEN RAISE(ABORT,'MONTH_CLOSED') END;
  UPDATE items SET stock=stock-NEW.quantity,updated_at=CURRENT_TIMESTAMP,movement_source='claim',
    movement_ref=CAST(NEW.id AS TEXT),movement_actor=COALESCE((SELECT actor_id FROM claim_supplements WHERE receipt_key=NEW.supplement_key),NEW.user_id),
    movement_reason=NEW.note
    WHERE id=NEW.item_id AND active=1 AND EXISTS (
      SELECT 1 FROM subcategories s JOIN categories c ON c.id=s.category_id
      WHERE s.id=items.subcategory_id AND s.active=1 AND c.active=1 AND c.employee_visible=1
    ) AND stock>=NEW.quantity AND NEW.quantity>0 AND typeof(NEW.quantity)='integer'
    AND COALESCE((SELECT deduct_stock FROM claim_supplements WHERE receipt_key=NEW.supplement_key),1)=1;
  SELECT CASE WHEN changes()=0 AND COALESCE((SELECT deduct_stock FROM claim_supplements WHERE receipt_key=NEW.supplement_key),1)=1
    THEN RAISE(ABORT,'INSUFFICIENT_STOCK') END;
  INSERT INTO audit_logs(actor_id,actor_name,action,target_type,target_id,detail)
    SELECT COALESCE(s.actor_id,NEW.user_id),COALESCE(u.name,NEW.user_name),
      CASE WHEN s.receipt_key IS NULL THEN 'claim' ELSE 'supplement_claim' END,
      'claim',CAST(NEW.id AS TEXT),json_object('quantity',NEW.quantity,'itemId',NEW.item_id,'reason',s.reason,'warehouseId',NEW.warehouse_id)
    FROM (SELECT 1) LEFT JOIN claim_supplements s ON s.receipt_key=NEW.supplement_key LEFT JOIN users u ON u.user_id=s.actor_id;
END;

CREATE VIEW stock_accounting_events AS
SELECT m.item_id,
  CASE WHEN m.source='replenishment' THEN r.warehouse_id
    WHEN m.source IN ('claim','claim_edit','claim_delete') THEN cl.warehouse_id
    ELSE COALESCE(a.warehouse_id,1) END AS warehouse_id,
  date(m.created_at,'+8 hours') AS posting_date,
  CASE WHEN m.source='opening' THEN 'opening'
    WHEN m.source='replenishment' THEN 'receipt'
    WHEN a.reason LIKE '入库冲销 RK-%' THEN 'receipt_reverse'
    WHEN m.source IN ('claim','claim_edit','claim_delete') THEN 'claim'
    ELSE 'adjustment' END AS kind,
  m.stock_after-m.stock_before AS delta,
  COALESCE(m.source_id,CAST(m.id AS TEXT)) AS source_id,
  m.actor_id,m.reason
FROM inventory_movements m
LEFT JOIN warehouse_stock_adjustments a ON m.source_id='warehouse-adjustment:'||a.id
LEFT JOIN replenishments r ON m.source='replenishment' AND m.source_id=CAST(r.id AS TEXT)
LEFT JOIN claims cl ON m.source IN ('claim','claim_edit','claim_delete') AND m.source_id=CAST(cl.id AS TEXT)
UNION ALL
SELECT item_id,source_id,date(created_at,'+8 hours'),'transfer_out',-quantity,CAST(id AS TEXT),actor_id,NULL FROM warehouse_transfers
UNION ALL
SELECT item_id,destination_id,date(created_at,'+8 hours'),'transfer_in',quantity,CAST(id AS TEXT),actor_id,NULL FROM warehouse_transfers;
