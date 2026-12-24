ALTER TABLE replenishments ADD COLUMN completed_by TEXT;
--> statement-breakpoint
ALTER TABLE replenishments ADD COLUMN completed_by_name TEXT;
--> statement-breakpoint
CREATE TRIGGER replenish_stock_on_completion
AFTER UPDATE OF status ON replenishments
WHEN OLD.status IN ('draft','ordered') AND NEW.status='completed'
BEGIN
  UPDATE items SET stock=stock+NEW.quantity,updated_at=CURRENT_TIMESTAMP WHERE id=NEW.item_id;
  INSERT INTO audit_logs (actor_id,actor_name,action,target_type,target_id,detail)
  VALUES (NEW.completed_by,NEW.completed_by_name,'complete_replenishment','replenishment',CAST(NEW.id AS TEXT),json_object('quantity',NEW.quantity,'itemId',NEW.item_id));
END;
