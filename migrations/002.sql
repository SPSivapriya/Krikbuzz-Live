ALTER TABLE matches ADD COLUMN stream text NOT NULL DEFAULT 'demo';
CREATE INDEX fixture_stream ON matches(stream,id DESC);
CREATE INDEX fixture_finish ON matches(stream,completed DESC) WHERE status='completed';
CREATE INDEX picks_innings ON picks(innings);
INSERT INTO teams(name) VALUES ('England'),('South Africa'),('New Zealand'),('Pakistan'),('Sri Lanka'),('Bangladesh'),('Afghanistan'),('West Indies') ON CONFLICT DO NOTHING;
UPDATE series SET name='Krikbuzz simulated series' WHERE id='demo';
