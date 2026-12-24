ALTER TABLE replenishments ADD COLUMN warehouse_id INTEGER REFERENCES warehouses(id);
--> statement-breakpoint
ALTER TABLE replenishments ADD COLUMN warehouse_name TEXT;
--> statement-breakpoint
ALTER TABLE replenishments ADD COLUMN warehouse_address TEXT;
--> statement-breakpoint
CREATE TRIGGER replenish_selected_warehouse AFTER UPDATE OF status ON replenishments
WHEN OLD.status IN ('draft','ordered') AND NEW.status='completed' AND NEW.warehouse_id<>1
BEGIN
  INSERT INTO warehouse_stock(warehouse_id,item_id,quantity)
    VALUES (NEW.warehouse_id,NEW.item_id,NEW.quantity)
    ON CONFLICT(warehouse_id,item_id) DO UPDATE SET quantity=quantity+excluded.quantity;
END;
