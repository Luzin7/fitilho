DROP TRIGGER IF EXISTS solo_readings_rating_insert;
DROP TRIGGER IF EXISTS solo_readings_rating_update;
CREATE TRIGGER IF NOT EXISTS solo_readings_rating_insert BEFORE INSERT ON solo_readings WHEN NEW.rating IS NOT NULL AND (NEW.rating < 0.5 OR NEW.rating > 5 OR ROUND(NEW.rating * 2) != NEW.rating * 2) BEGIN SELECT RAISE(ABORT,'rating must be between 0.5 and 5 in steps of 0.5'); END;
CREATE TRIGGER IF NOT EXISTS solo_readings_rating_update BEFORE UPDATE OF rating ON solo_readings WHEN NEW.rating IS NOT NULL AND (NEW.rating < 0.5 OR NEW.rating > 5 OR ROUND(NEW.rating * 2) != NEW.rating * 2) BEGIN SELECT RAISE(ABORT,'rating must be between 0.5 and 5 in steps of 0.5'); END;
