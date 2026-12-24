ALTER TABLE desktop_claim_requests ADD COLUMN hold_until TEXT;
--> statement-breakpoint
ALTER TABLE desktop_claim_requests ADD COLUMN cancelled_at TEXT;
--> statement-breakpoint
CREATE INDEX claim_request_warehouse_holds ON desktop_claim_requests(warehouse_id,status,hold_until);
--> statement-breakpoint
CREATE VIEW claim_stock_holds AS
SELECT r.id AS request_id,r.warehouse_id,j.value->>'itemId' AS item_id,j.value->>'quantity' AS quantity
FROM desktop_claim_requests r,json_each(r.lines) j
WHERE r.status='pending' AND r.hold_until>CURRENT_TIMESTAMP;
--> statement-breakpoint
CREATE VIEW available_warehouse_inventory AS
SELECT w.*,COALESCE(h.quantity,0) AS held,
  w.quantity-COALESCE(h.quantity,0) AS available
FROM warehouse_inventory w
LEFT JOIN (SELECT warehouse_id,item_id,SUM(quantity) AS quantity FROM claim_stock_holds GROUP BY warehouse_id,item_id) h
  ON h.warehouse_id=w.warehouse_id AND h.item_id=w.item_id;
--> statement-breakpoint
CREATE TRIGGER reserve_request_stock BEFORE INSERT ON desktop_claim_requests
WHEN NEW.hold_until IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM desktop_claim_requests WHERE user_id=NEW.user_id AND request_key=NEW.request_key)
  AND EXISTS (
    SELECT 1 FROM json_each(NEW.lines) j
    LEFT JOIN available_warehouse_inventory a ON a.warehouse_id=NEW.warehouse_id AND a.item_id=j.value->>'itemId'
    WHERE COALESCE(a.available,0)<j.value->>'quantity'
  )
BEGIN
  SELECT RAISE(ABORT,'STOCK_RESERVED');
END;
--> statement-breakpoint
CREATE TRIGGER protect_request_reservations BEFORE UPDATE OF status ON desktop_claim_requests
WHEN OLD.status='pending' AND NEW.status='approved' AND EXISTS(
  SELECT 1 FROM json_each(NEW.lines) j
  LEFT JOIN available_warehouse_inventory a ON a.warehouse_id=NEW.warehouse_id AND a.item_id=j.value->>'itemId'
  WHERE COALESCE(a.available,0)+CASE WHEN OLD.hold_until>CURRENT_TIMESTAMP THEN j.value->>'quantity' ELSE 0 END<j.value->>'quantity'
)
BEGIN
  SELECT RAISE(ABORT,'STOCK_RESERVED');
END;
--> statement-breakpoint
CREATE TRIGGER protect_reserved_transfer BEFORE INSERT ON warehouse_transfers
WHEN NOT EXISTS(
  SELECT 1 FROM available_warehouse_inventory a
  WHERE a.warehouse_id=NEW.source_id AND a.item_id=NEW.item_id AND a.available>=NEW.quantity
)
BEGIN
  SELECT RAISE(ABORT,'WAREHOUSE_STOCK');
END;
--> statement-breakpoint
CREATE TRIGGER protect_reserved_manual_stock BEFORE UPDATE OF stock ON items
WHEN NEW.stock<OLD.stock AND NEW.movement_source IN ('adjustment','import')
  AND EXISTS (SELECT 1 FROM available_warehouse_inventory a WHERE a.warehouse_id=1 AND a.item_id=OLD.id
    AND a.held>0 AND a.available+NEW.stock-OLD.stock<0)
BEGIN
  SELECT RAISE(ABORT,'WAREHOUSE_STOCK');
END;
--> statement-breakpoint
ALTER TABLE replenishments ADD COLUMN target_warehouse_id INTEGER REFERENCES warehouses(id);
--> statement-breakpoint
CREATE TRIGGER reject_archived_replenishment BEFORE UPDATE OF status ON replenishments
WHEN OLD.status IN ('draft','ordered') AND NEW.status='completed' AND NOT EXISTS(
  SELECT 1 FROM items i JOIN subcategories s ON s.id=i.subcategory_id JOIN categories c ON c.id=s.category_id
  WHERE i.id=NEW.item_id AND i.active=1 AND s.active=1 AND c.active=1
)
BEGIN
  SELECT RAISE(ABORT,'ITEM_ARCHIVED');
END;
--> statement-breakpoint
CREATE TABLE warehouse_stock_adjustments (
  id INTEGER PRIMARY KEY,
  warehouse_id INTEGER NOT NULL REFERENCES warehouses(id),
  item_id INTEGER NOT NULL REFERENCES items(id),
  before_quantity INTEGER NOT NULL,
  after_quantity INTEGER NOT NULL CHECK(after_quantity>=0),
  reason TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TRIGGER warehouse_adjustment_stock AFTER INSERT ON warehouse_stock_adjustments
BEGIN
  SELECT CASE WHEN NOT EXISTS(
    SELECT 1 FROM available_warehouse_inventory WHERE warehouse_id=NEW.warehouse_id AND item_id=NEW.item_id
      AND quantity=NEW.before_quantity AND held<=NEW.after_quantity
  ) THEN RAISE(ABORT,'WAREHOUSE_STOCK') END;
  INSERT INTO warehouse_stock(warehouse_id,item_id,quantity)
    SELECT NEW.warehouse_id,NEW.item_id,NEW.after_quantity WHERE NEW.warehouse_id<>1
    ON CONFLICT(warehouse_id,item_id) DO UPDATE SET quantity=excluded.quantity;
  UPDATE items SET stock=stock+NEW.after_quantity-NEW.before_quantity,updated_at=CURRENT_TIMESTAMP,
    movement_source=CASE WHEN NEW.after_quantity<NEW.before_quantity THEN 'loss' ELSE 'adjustment' END,
    movement_ref='warehouse-adjustment:'||NEW.id,movement_actor=NEW.actor_id,movement_reason=NEW.reason
    WHERE id=NEW.item_id AND NEW.after_quantity<>NEW.before_quantity;
END;
--> statement-breakpoint
CREATE TABLE legacy_claim_owners (
  source_key TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  mapped_by TEXT NOT NULL,
  mapped_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE INDEX legacy_claim_owners_member ON legacy_claim_owners(user_id);
--> statement-breakpoint
CREATE TABLE claim_review_deliveries (
  request_id INTEGER NOT NULL REFERENCES desktop_claim_requests(id),
  user_id TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','sending','accepted','failed','cancelled')),
  attempts INTEGER NOT NULL DEFAULT 0,
  due_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  process_key TEXT,
  PRIMARY KEY(request_id,user_id)
);
--> statement-breakpoint
CREATE INDEX claim_delivery_due ON claim_review_deliveries(state,due_at);
--> statement-breakpoint
CREATE TRIGGER enqueue_claim_review_delivery AFTER INSERT ON desktop_claim_requests
BEGIN
  INSERT INTO claim_review_deliveries(request_id,user_id)
    SELECT NEW.id,m.user_id FROM member_access m WHERE m.notify_review=1 AND m.user_id<>NEW.user_id
      AND EXISTS(SELECT 1 FROM json_each(m.permissions) WHERE value='review');
  UPDATE desktop_claim_requests SET notice_status='no_recipients' WHERE id=NEW.id
    AND NOT EXISTS(SELECT 1 FROM claim_review_deliveries WHERE request_id=NEW.id);
END;
--> statement-breakpoint
ALTER TABLE directory_sync ADD COLUMN full_synced_at TEXT;
