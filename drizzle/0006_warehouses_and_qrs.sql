CREATE TABLE warehouses (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, address TEXT NOT NULL DEFAULT '');
--> statement-breakpoint
INSERT INTO warehouses(id,name) VALUES (1,'一号仓'),(2,'二号仓');
--> statement-breakpoint
CREATE TABLE warehouse_stock (warehouse_id INTEGER NOT NULL REFERENCES warehouses(id), item_id INTEGER NOT NULL REFERENCES items(id), quantity INTEGER NOT NULL CHECK(quantity>=0), PRIMARY KEY(warehouse_id,item_id), CHECK(warehouse_id<>1));
--> statement-breakpoint
CREATE VIEW warehouse_inventory AS
SELECT w.id AS warehouse_id,i.id AS item_id,
CASE WHEN w.id=1 THEN i.stock-COALESCE((SELECT SUM(quantity) FROM warehouse_stock WHERE item_id=i.id),0)
ELSE COALESCE(ws.quantity,0) END AS quantity
FROM warehouses w CROSS JOIN items i LEFT JOIN warehouse_stock ws ON ws.warehouse_id=w.id AND ws.item_id=i.id;
--> statement-breakpoint
CREATE TABLE warehouse_transfers (id INTEGER PRIMARY KEY, item_id INTEGER NOT NULL REFERENCES items(id), source_id INTEGER NOT NULL REFERENCES warehouses(id), destination_id INTEGER NOT NULL REFERENCES warehouses(id), quantity INTEGER NOT NULL CHECK(quantity>0), actor_id TEXT NOT NULL, request_key TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, CHECK(source_id<>destination_id));
--> statement-breakpoint
CREATE TRIGGER transfer_warehouse_stock AFTER INSERT ON warehouse_transfers
BEGIN
  SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM warehouse_inventory WHERE warehouse_id=NEW.source_id AND item_id=NEW.item_id AND quantity>=NEW.quantity) THEN RAISE(ABORT,'WAREHOUSE_STOCK') END;
  UPDATE warehouse_stock SET quantity=quantity-NEW.quantity WHERE warehouse_id=NEW.source_id AND item_id=NEW.item_id;
  INSERT INTO warehouse_stock(warehouse_id,item_id,quantity) SELECT NEW.destination_id,NEW.item_id,NEW.quantity WHERE NEW.destination_id<>1
  ON CONFLICT(warehouse_id,item_id) DO UPDATE SET quantity=quantity+excluded.quantity;
END;
--> statement-breakpoint
ALTER TABLE claims ADD COLUMN warehouse_id INTEGER REFERENCES warehouses(id);
--> statement-breakpoint
ALTER TABLE claims ADD COLUMN warehouse_name TEXT;
--> statement-breakpoint
ALTER TABLE claims ADD COLUMN warehouse_address TEXT;
--> statement-breakpoint
CREATE TRIGGER allocate_claim_warehouse BEFORE INSERT ON claims
WHEN NEW.status='completed' AND NOT EXISTS(SELECT 1 FROM claims WHERE user_id=NEW.user_id AND request_key=NEW.request_key)
BEGIN
  SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM warehouse_inventory WHERE warehouse_id=COALESCE(NEW.warehouse_id,1) AND item_id=NEW.item_id AND quantity>=NEW.quantity) THEN RAISE(ABORT,'INSUFFICIENT_STOCK') END;
  UPDATE warehouse_stock SET quantity=quantity-NEW.quantity WHERE warehouse_id=NEW.warehouse_id AND item_id=NEW.item_id;
END;
--> statement-breakpoint
CREATE TRIGGER edit_claim_warehouse BEFORE UPDATE OF quantity ON claims WHEN NEW.quantity<>OLD.quantity
BEGIN
  SELECT CASE WHEN NEW.quantity>OLD.quantity AND NOT EXISTS(SELECT 1 FROM warehouse_inventory WHERE warehouse_id=COALESCE(OLD.warehouse_id,1) AND item_id=OLD.item_id AND quantity>=NEW.quantity-OLD.quantity) THEN RAISE(ABORT,'INSUFFICIENT_STOCK') END;
  INSERT INTO warehouse_stock(warehouse_id,item_id,quantity)
  SELECT OLD.warehouse_id,OLD.item_id,MAX(0,OLD.quantity-NEW.quantity) WHERE OLD.warehouse_id>1
  ON CONFLICT(warehouse_id,item_id) DO UPDATE SET quantity=quantity+OLD.quantity-NEW.quantity;
END;
--> statement-breakpoint
CREATE TRIGGER protect_warehouse_allocations BEFORE UPDATE OF stock ON items
WHEN NEW.stock<OLD.stock AND EXISTS(SELECT 1 FROM warehouse_stock WHERE item_id=OLD.id AND quantity>0)
AND NEW.stock < (SELECT SUM(quantity) FROM warehouse_stock WHERE item_id=OLD.id)
BEGIN
  SELECT RAISE(ABORT,'WAREHOUSE_STOCK');
END;
--> statement-breakpoint
CREATE TABLE claim_qrs (code TEXT PRIMARY KEY, name TEXT NOT NULL, target TEXT NOT NULL, warehouse_id INTEGER REFERENCES warehouses(id));
