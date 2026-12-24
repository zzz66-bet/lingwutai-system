CREATE TRIGGER require_supply_to_office_transfer BEFORE INSERT ON warehouse_transfers
WHEN NEW.source_id=1 OR NEW.destination_id<>1
BEGIN
  SELECT RAISE(ABORT,'TRANSFER_DIRECTION');
END;
