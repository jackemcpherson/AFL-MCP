-- Schema hygiene (backwards-compatible with previous Worker):
-- 1. Classify Windsor Park (Launceston, TAS) as an open-air venue ('none') so
--    outdoor weather queries include it alongside other uncovered grounds.
-- 2. Drop unused match_stats_refresh.provider_updated_at (never read or written).
-- 3. Align pav_matches_insert with pav_matches_update (0048): only played
--    matches (`status = 'Complete'`) queue a PAV rebuild.

UPDATE venues SET roof = 'none' WHERE name = 'Windsor Park' AND roof IS NULL;

ALTER TABLE match_stats_refresh DROP COLUMN provider_updated_at;

DROP TRIGGER IF EXISTS pav_matches_insert;
CREATE TRIGGER pav_matches_insert AFTER INSERT ON matches
WHEN NEW.status = 'Complete'
BEGIN
  INSERT INTO pav_rebuild_queue(season_id,reason)
  SELECT s.id,'statistics' FROM seasons s JOIN competitions c ON c.id=s.competition_id
  WHERE s.id=NEW.season_id
    AND ((c.code='AFLM' AND s.year>=1998) OR (c.code='AFLW' AND s.year>=2017))
  ON CONFLICT(season_id) DO NOTHING;
END;
