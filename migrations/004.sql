CREATE TABLE fan_favourites(uid integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, team text NOT NULL REFERENCES teams(name));
CREATE TABLE fan_votes(match_id bigint REFERENCES matches(id) ON DELETE CASCADE,uid integer REFERENCES users(id) ON DELETE CASCADE,team text NOT NULL REFERENCES teams(name),PRIMARY KEY(match_id,uid));
-- Keep only the last reaction per fan and stream.
CREATE TABLE fan_reactions(stream text, uid integer REFERENCES users(id) ON DELETE CASCADE, seq bigint NOT NULL, emoji text NOT NULL, PRIMARY KEY(stream,uid));
CREATE INDEX reaction_counts ON fan_reactions(stream,seq);
