UPDATE categories SET name='办公用品',sort_order=10 WHERE code='office';
--> statement-breakpoint
UPDATE categories SET name='礼品',sort_order=30 WHERE code='gift';
--> statement-breakpoint
INSERT INTO categories(name,code,sort_order,employee_visible)
SELECT '办公电脑','computer',20,1 WHERE EXISTS (SELECT 1 FROM categories)
ON CONFLICT(code) DO UPDATE SET name=excluded.name,sort_order=excluded.sort_order,employee_visible=1;
--> statement-breakpoint
INSERT INTO subcategories(category_id,name,code,sort_order)
SELECT id,'电脑整机','computers',10 FROM categories WHERE code='computer'
ON CONFLICT DO NOTHING;
