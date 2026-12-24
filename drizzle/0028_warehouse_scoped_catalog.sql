ALTER TABLE categories ADD COLUMN warehouse_id INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE subcategories ADD COLUMN warehouse_id INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE items ADD COLUMN warehouse_id INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
CREATE INDEX categories_warehouse_idx ON categories(warehouse_id, active, sort_order);
--> statement-breakpoint
CREATE INDEX subcategories_warehouse_idx ON subcategories(warehouse_id, category_id, sort_order);
--> statement-breakpoint
CREATE INDEX items_warehouse_idx ON items(warehouse_id, subcategory_id, id);
