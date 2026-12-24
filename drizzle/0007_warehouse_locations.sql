CREATE TABLE warehouse_locations (
  id INTEGER PRIMARY KEY, warehouse_id INTEGER NOT NULL REFERENCES warehouses(id), name TEXT NOT NULL,
  UNIQUE(warehouse_id,name), UNIQUE(warehouse_id,id)
);
--> statement-breakpoint
CREATE TABLE item_warehouse_locations (
  warehouse_id INTEGER NOT NULL, item_id INTEGER NOT NULL REFERENCES items(id), location_id INTEGER NOT NULL,
  PRIMARY KEY(warehouse_id,item_id),
  FOREIGN KEY(warehouse_id,location_id) REFERENCES warehouse_locations(warehouse_id,id)
);
--> statement-breakpoint
INSERT INTO warehouse_locations(warehouse_id,name)
SELECT DISTINCT 1,TRIM(storage_location) FROM items WHERE TRIM(COALESCE(storage_location,''))<>'';
