CREATE TABLE member_access (
  user_id TEXT PRIMARY KEY NOT NULL,
  permissions TEXT NOT NULL CHECK(json_valid(permissions) AND json_type(permissions)='array'),
  notify_review INTEGER NOT NULL DEFAULT 0 CHECK(notify_review IN (0,1)),
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE desktop_claim_requests (
  id INTEGER PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(user_id),
  user_name TEXT NOT NULL,
  department_id TEXT NOT NULL,
  department_name TEXT NOT NULL,
  request_key TEXT NOT NULL,
  warehouse_id INTEGER NOT NULL REFERENCES warehouses(id),
  category_code TEXT NOT NULL,
  location_id INTEGER REFERENCES warehouse_locations(id),
  lines TEXT NOT NULL CHECK(json_valid(lines) AND json_type(lines)='array'),
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
  reviewed_by TEXT,
  review_note TEXT,
  reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  notice_status TEXT NOT NULL DEFAULT 'pending',
  notice_at TEXT,
  UNIQUE(user_id,request_key)
);
--> statement-breakpoint
CREATE INDEX desktop_claim_requests_status ON desktop_claim_requests(status,id);
--> statement-breakpoint
CREATE TRIGGER approve_desktop_claim AFTER UPDATE OF status ON desktop_claim_requests
WHEN OLD.status='pending' AND NEW.status='approved'
BEGIN
  SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM warehouses WHERE id=NEW.warehouse_id AND active=1)
    THEN RAISE(ABORT,'WAREHOUSE_ARCHIVED') END;
  SELECT CASE WHEN NEW.category_code<>'welcome-kit' AND EXISTS(
      SELECT 1 FROM json_each(NEW.lines) j WHERE NOT EXISTS (
        SELECT 1 FROM items i JOIN subcategories s ON s.id=i.subcategory_id JOIN categories c ON c.id=s.category_id
        WHERE i.id=json_extract(j.value,'$.itemId') AND c.code=NEW.category_code
      )
    ) THEN RAISE(ABORT,'ITEM_CLAIM_DENIED') END;
  SELECT CASE WHEN NEW.location_id IS NOT NULL AND EXISTS(
      SELECT 1 FROM json_each(NEW.lines) j WHERE NOT EXISTS (
        SELECT 1 FROM warehouse_pickup_items p WHERE p.location_id=NEW.location_id
          AND p.warehouse_id=NEW.warehouse_id AND p.item_id=json_extract(j.value,'$.itemId')
      )
    ) THEN RAISE(ABORT,'QR_LOCATION_ITEM') END;
  INSERT INTO claims(user_id,user_name,department_id,department_name,item_id,quantity,note,request_key,warehouse_id,warehouse_name,warehouse_address,warehouse_location)
    SELECT NEW.user_id,NEW.user_name,NEW.department_id,NEW.department_name,json_extract(j.value,'$.itemId'),json_extract(j.value,'$.quantity'),
      NEW.note,(CASE WHEN NEW.category_code='welcome-kit' THEN 'welcome:' ELSE 'custom:' END)||'desktop-'||NEW.id||':'||j.key,
      w.id,w.name,w.address,l.name
    FROM json_each(NEW.lines) j JOIN warehouses w ON w.id=NEW.warehouse_id LEFT JOIN warehouse_locations l ON l.id=NEW.location_id;
END;
