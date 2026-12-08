CREATE TABLE IF NOT EXISTS room_presence (
  room_id uuid NOT NULL REFERENCES game_rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  instance_id text NOT NULL,
  last_seen timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, user_id, instance_id)
);
CREATE INDEX IF NOT EXISTS room_presence_room_last_seen_idx ON room_presence (room_id, last_seen);
ALTER TABLE room_presence ENABLE ROW LEVEL SECURITY;
