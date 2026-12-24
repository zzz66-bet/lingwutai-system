ALTER TABLE claims ADD COLUMN claim_group TEXT GENERATED ALWAYS AS (
  CASE WHEN request_key GLOB 'category:*:*' OR request_key GLOB 'custom:*:*' OR request_key GLOB 'welcome:*:*'
    THEN substr(request_key,1,instr(request_key,':')+instr(substr(request_key,instr(request_key,':')+1),':')-1)
    ELSE 'single:'||id END
) VIRTUAL;
--> statement-breakpoint
ALTER TABLE claims ADD COLUMN return_on_delete INTEGER NOT NULL DEFAULT 0 CHECK(return_on_delete IN (0,1));
--> statement-breakpoint
CREATE INDEX claims_user_group ON claims(user_id,claim_group,id);
--> statement-breakpoint
CREATE TRIGGER record_claim_deletion AFTER UPDATE OF status ON claims
WHEN OLD.status='completed' AND NEW.status='deleted'
BEGIN
  INSERT INTO warehouse_stock(warehouse_id,item_id,quantity)
    SELECT NEW.warehouse_id,NEW.item_id,NEW.quantity WHERE NEW.return_on_delete=1 AND NEW.warehouse_id>1
    ON CONFLICT(warehouse_id,item_id) DO UPDATE SET quantity=quantity+excluded.quantity;
  UPDATE items SET stock=stock+NEW.quantity,updated_at=CURRENT_TIMESTAMP,movement_source='claim_delete',
    movement_ref=CAST(NEW.id AS TEXT),movement_actor=NEW.changed_by,movement_reason=NEW.change_reason
    WHERE NEW.return_on_delete=1 AND id=NEW.item_id;
  INSERT INTO audit_logs(actor_id,actor_name,action,target_type,target_id,detail)
    VALUES (NEW.changed_by,COALESCE((SELECT name FROM users WHERE user_id=NEW.changed_by),NEW.changed_by),
      'delete_claim','claim',CAST(NEW.id AS TEXT),json_object('quantity',NEW.quantity,'reason',NEW.change_reason,'returnStock',NEW.return_on_delete));
END;
