ALTER TABLE items ADD COLUMN storage_warehouse_id INTEGER REFERENCES warehouses(id);
