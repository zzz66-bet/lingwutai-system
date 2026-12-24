ALTER TABLE desktop_claim_requests ADD COLUMN self_review_requested INTEGER NOT NULL DEFAULT 0 CHECK(self_review_requested IN (0,1));
--> statement-breakpoint
DROP TRIGGER enqueue_claim_review_delivery;
--> statement-breakpoint
CREATE TRIGGER enqueue_claim_review_delivery AFTER INSERT ON desktop_claim_requests
BEGIN
  INSERT INTO claim_review_deliveries(request_id,user_id)
    SELECT NEW.id,m.user_id FROM member_access m WHERE m.notify_review=1 AND m.user_id<>NEW.user_id
      AND EXISTS(SELECT 1 FROM json_each(m.permissions) WHERE value='review')
    UNION ALL SELECT NEW.id,NEW.user_id WHERE NEW.self_review_requested=1;
  UPDATE desktop_claim_requests SET notice_status='no_recipients' WHERE id=NEW.id
    AND NOT EXISTS(SELECT 1 FROM claim_review_deliveries WHERE request_id=NEW.id);
END;
--> statement-breakpoint
UPDATE claim_qrs SET name='入职工具包' WHERE code='welcome-kit' AND name IN ('新人礼包','入职礼包');
