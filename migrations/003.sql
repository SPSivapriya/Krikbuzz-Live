-- Completed fixtures may be compacted into a single lossless gzip block.
-- Active fixtures and the latest fixture of each stream stay in balls.
CREATE TABLE match_archives (
  match_id bigint PRIMARY KEY REFERENCES matches(id),
  stream text NOT NULL,
  first_seq bigint NOT NULL,
  last_seq bigint NOT NULL,
  ball_count int NOT NULL CHECK(ball_count > 0),
  ai_count int NOT NULL CHECK(ai_count BETWEEN 0 AND ball_count),
  raw_bytes bigint NOT NULL,
  checksum text NOT NULL,
  payload bytea NOT NULL,
  archived_at timestamptz NOT NULL DEFAULT now(),
  CHECK(last_seq-first_seq+1=ball_count),
  UNIQUE(stream,first_seq)
);
CREATE INDEX archive_stream_end ON match_archives(stream,last_seq);
ALTER TABLE innings ADD COLUMN declared boolean NOT NULL DEFAULT false;
UPDATE innings i SET declared=coalesce((b.data->'score'->>'declared')::boolean,false)
FROM balls b WHERE b.innings_id=i.id AND b.seq=i.last_seq
 AND (b.data->'score'->>'declared')='true';
