ALTER TABLE claims ADD COLUMN note TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE claims ADD COLUMN request_key TEXT;
--> statement-breakpoint
ALTER TABLE claims ADD COLUMN changed_by TEXT;
--> statement-breakpoint
ALTER TABLE claims ADD COLUMN change_reason TEXT;
--> statement-breakpoint
ALTER TABLE claims ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE UNIQUE INDEX claims_request_key ON claims(user_id,request_key) WHERE request_key IS NOT NULL;
--> statement-breakpoint
ALTER TABLE categories ADD COLUMN employee_visible INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
UPDATE categories SET employee_visible=1 WHERE code IN ('gift','office');
--> statement-breakpoint
ALTER TABLE items ADD COLUMN movement_source TEXT;
--> statement-breakpoint
ALTER TABLE items ADD COLUMN movement_ref TEXT;
--> statement-breakpoint
ALTER TABLE items ADD COLUMN movement_actor TEXT;
--> statement-breakpoint
ALTER TABLE items ADD COLUMN movement_reason TEXT;
--> statement-breakpoint
CREATE TABLE inventory_movements (
  id INTEGER PRIMARY KEY,
  item_id INTEGER NOT NULL REFERENCES items(id),
  stock_before INTEGER NOT NULL,
  stock_after INTEGER NOT NULL,
  source TEXT NOT NULL,
  source_id TEXT,
  actor_id TEXT,
  reason TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE INDEX inventory_movements_item ON inventory_movements(item_id,id);
--> statement-breakpoint
CREATE TRIGGER record_inventory_change AFTER UPDATE OF stock ON items
WHEN NEW.stock<>OLD.stock
BEGIN
  INSERT INTO inventory_movements(item_id,stock_before,stock_after,source,source_id,actor_id,reason)
    VALUES (NEW.id,OLD.stock,NEW.stock,COALESCE(NEW.movement_source,'adjustment'),NEW.movement_ref,NEW.movement_actor,NEW.movement_reason);
END;
--> statement-breakpoint
CREATE TRIGGER record_opening_stock AFTER INSERT ON items
WHEN NEW.stock<>0
BEGIN
  INSERT INTO inventory_movements(item_id,stock_before,stock_after,source,source_id,actor_id,reason)
    VALUES (NEW.id,0,NEW.stock,COALESCE(NEW.movement_source,'opening'),NEW.movement_ref,NEW.movement_actor,NEW.movement_reason);
END;
--> statement-breakpoint
CREATE TRIGGER claim_stock_after_create AFTER INSERT ON claims
BEGIN
  UPDATE items SET stock=stock-NEW.quantity,updated_at=CURRENT_TIMESTAMP,movement_source='claim',movement_ref=CAST(NEW.id AS TEXT),movement_actor=NEW.user_id,movement_reason=NEW.note
    WHERE id=NEW.item_id AND active=1 AND EXISTS (SELECT 1 FROM subcategories s JOIN categories c ON c.id=s.category_id WHERE s.id=items.subcategory_id AND s.active=1 AND c.active=1 AND c.employee_visible=1) AND stock>=NEW.quantity AND NEW.quantity>0 AND typeof(NEW.quantity)='integer';
  SELECT CASE WHEN changes()=0 THEN RAISE(ABORT,'INSUFFICIENT_STOCK') END;
  INSERT INTO audit_logs(actor_id,actor_name,action,target_type,target_id,detail)
    VALUES (NEW.user_id,NEW.user_name,'claim','claim',CAST(NEW.id AS TEXT),json_object('quantity',NEW.quantity,'itemId',NEW.item_id));
END;
--> statement-breakpoint
CREATE TRIGGER claim_stock_after_edit AFTER UPDATE OF quantity ON claims
WHEN NEW.quantity<>OLD.quantity
BEGIN
  UPDATE items SET stock=stock-(NEW.quantity-OLD.quantity),updated_at=CURRENT_TIMESTAMP,movement_source='claim_edit',movement_ref=CAST(NEW.id AS TEXT),movement_actor=NEW.changed_by,movement_reason=NEW.change_reason
    WHERE id=NEW.item_id AND (NEW.quantity<OLD.quantity OR stock>=NEW.quantity-OLD.quantity) AND NEW.quantity>0 AND typeof(NEW.quantity)='integer';
  SELECT CASE WHEN changes()=0 THEN RAISE(ABORT,'INSUFFICIENT_STOCK') END;
  INSERT INTO audit_logs(actor_id,actor_name,action,target_type,target_id,detail)
    SELECT NEW.changed_by,COALESCE((SELECT name FROM users WHERE user_id=NEW.changed_by),NEW.changed_by),'update_quantity','claim',CAST(NEW.id AS TEXT),json_object('before',OLD.quantity,'after',NEW.quantity,'reason',NEW.change_reason);
END;
--> statement-breakpoint
DROP TRIGGER replenish_stock_on_completion;
--> statement-breakpoint
CREATE TRIGGER replenish_stock_on_completion AFTER UPDATE OF status ON replenishments
WHEN OLD.status IN ('draft','ordered') AND NEW.status='completed'
BEGIN
  UPDATE items SET stock=stock+NEW.quantity,updated_at=CURRENT_TIMESTAMP,movement_source='replenishment',movement_ref=CAST(NEW.id AS TEXT),movement_actor=NEW.completed_by,movement_reason=NULL WHERE id=NEW.item_id;
  INSERT INTO audit_logs(actor_id,actor_name,action,target_type,target_id,detail)
    VALUES (NEW.completed_by,NEW.completed_by_name,'complete_replenishment','replenishment',CAST(NEW.id AS TEXT),json_object('quantity',NEW.quantity,'itemId',NEW.item_id));
END;
--> statement-breakpoint
CREATE INDEX claims_department_id ON claims(department_id);
