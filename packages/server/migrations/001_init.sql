-- Dopamine initial schema (PostgreSQL 15+). Prize tables are structurally locked to simulation.

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  password_hash text NOT NULL,
  username text NOT NULL,
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','RESTRICTED','SUSPENDED','DELETED')),
  age_attested_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_uq ON users (lower(email));
CREATE UNIQUE INDEX users_username_uq ON users (lower(username));

CREATE TABLE user_profiles (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 40),
  bio text NOT NULL DEFAULT '' CHECK (char_length(bio) <= 280),
  avatar_color text NOT NULL DEFAULT '#FF5C8A',
  profile_visibility text NOT NULL DEFAULT 'PUBLIC' CHECK (profile_visibility IN ('PUBLIC','FRIENDS','PRIVATE')),
  activity_visibility text NOT NULL DEFAULT 'FRIENDS' CHECK (activity_visibility IN ('PUBLIC','FRIENDS','PRIVATE'))
);

CREATE TABLE user_settings (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE auth_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);
CREATE INDEX auth_sessions_user_idx ON auth_sessions (user_id);

CREATE TABLE roles (name text PRIMARY KEY);
INSERT INTO roles VALUES ('creator'), ('moderator'), ('admin');
CREATE TABLE user_roles (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL REFERENCES roles(name),
  PRIMARY KEY (user_id, role)
);

CREATE TABLE creators (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES users(id),
  handle text NOT NULL CHECK (handle ~ '^[a-z0-9_]{3,24}$'),
  display_name text NOT NULL,
  bio text NOT NULL DEFAULT '',
  portfolio_url text,
  avatar_color text NOT NULL DEFAULT '#5B8CFF',
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','SUSPENDED')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX creators_handle_uq ON creators (lower(handle));

CREATE TABLE creator_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id),
  display_name text NOT NULL,
  handle text NOT NULL,
  bio text NOT NULL,
  portfolio_url text,
  experience text NOT NULL,
  agreement_accepted_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REJECTED')),
  reviewed_by uuid REFERENCES users(id),
  review_note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX creator_app_one_pending ON creator_applications (user_id) WHERE status = 'PENDING';

CREATE TABLE game_categories (id serial PRIMARY KEY, name text NOT NULL UNIQUE);

CREATE TABLE games (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES creators(id),
  slug text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','TESTING','SUBMITTED','UNDER_REVIEW','APPROVED','PUBLISHED','REJECTED','SUSPENDED','ARCHIVED')),
  title text NOT NULL,
  tagline text NOT NULL DEFAULT '',
  category_id int REFERENCES game_categories(id),
  min_players int NOT NULL DEFAULT 2,
  max_players int NOT NULL DEFAULT 2,
  est_minutes int NOT NULL DEFAULT 3,
  accent_hue int NOT NULL DEFAULT 330,
  published_version_id uuid,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX games_status_idx ON games (status, published_at DESC);
CREATE INDEX games_creator_idx ON games (creator_id);

CREATE TABLE game_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  version_number int NOT NULL,
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','TESTING','SUBMITTED','UNDER_REVIEW','APPROVED','PUBLISHED','REJECTED','SUSPENDED','ARCHIVED')),
  spec jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  submitted_at timestamptz,
  published_at timestamptz,
  UNIQUE (game_id, version_number)
);
ALTER TABLE games ADD CONSTRAINT games_published_version_fk FOREIGN KEY (published_version_id) REFERENCES game_versions(id);

-- Published/approved/archived versions are immutable.
CREATE FUNCTION game_versions_immutable() RETURNS trigger AS $$
BEGIN
  IF OLD.status NOT IN ('DRAFT','TESTING') AND NEW.spec IS DISTINCT FROM OLD.spec THEN
    RAISE EXCEPTION 'game version % is immutable in status %', OLD.id, OLD.status;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER game_versions_immutable_trg BEFORE UPDATE ON game_versions
  FOR EACH ROW EXECUTE FUNCTION game_versions_immutable();

CREATE TABLE game_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id uuid NOT NULL REFERENCES game_versions(id) ON DELETE CASCADE,
  reviewer_id uuid NOT NULL REFERENCES users(id),
  decision text NOT NULL CHECK (decision IN ('START_REVIEW','APPROVE','REJECT','REQUEST_CHANGES','SUSPEND','UNSUSPEND')),
  reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX game_reviews_version_idx ON game_reviews (version_id, created_at);

CREATE TABLE game_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9]{6}$'),
  game_id uuid NOT NULL REFERENCES games(id),
  version_id uuid NOT NULL REFERENCES game_versions(id),
  host_id uuid NOT NULL REFERENCES users(id),
  is_test boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'LOBBY' CHECK (status IN ('LOBBY','IN_GAME','FINISHED','CLOSED','EXPIRED')),
  role_preference text NOT NULL DEFAULT 'RANDOM' CHECK (role_preference IN ('RANDOM','HOST_DRIVER','HOST_NAVIGATOR')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  last_activity_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX game_rooms_host_idx ON game_rooms (host_id);

CREATE TABLE room_members (
  room_id uuid NOT NULL REFERENCES game_rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id),
  ready boolean NOT NULL DEFAULT false,
  joined_at timestamptz NOT NULL DEFAULT now(),
  left_at timestamptz,
  PRIMARY KEY (room_id, user_id)
);
CREATE INDEX room_members_user_idx ON room_members (user_id) WHERE left_at IS NULL;

CREATE TABLE game_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES game_rooms(id),
  game_id uuid NOT NULL REFERENCES games(id),
  version_id uuid NOT NULL REFERENCES game_versions(id),
  is_test boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'IN_PROGRESS' CHECK (status IN ('IN_PROGRESS','COMPLETED','ABANDONED')),
  state jsonb NOT NULL,
  result jsonb,
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);
CREATE INDEX game_sessions_game_idx ON game_sessions (game_id, started_at) WHERE NOT is_test;
CREATE INDEX game_sessions_room_idx ON game_sessions (room_id);

CREATE TABLE game_players (
  session_id uuid NOT NULL REFERENCES game_sessions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id),
  role text NOT NULL,
  is_host boolean NOT NULL DEFAULT false,
  PRIMARY KEY (session_id, user_id)
);
CREATE INDEX game_players_user_idx ON game_players (user_id);

CREATE TABLE game_events (
  id serial PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES game_sessions(id) ON DELETE CASCADE,
  seq int NOT NULL,
  type text NOT NULL,
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, seq)
);

CREATE TABLE invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES game_rooms(id) ON DELETE CASCADE,
  from_user uuid NOT NULL REFERENCES users(id),
  to_user uuid NOT NULL REFERENCES users(id),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','ACCEPTED','DECLINED','EXPIRED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (room_id, to_user)
);
CREATE INDEX invitations_to_idx ON invitations (to_user, status);

CREATE TABLE friendships (
  user_a uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_b uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  requested_by uuid NOT NULL REFERENCES users(id),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','ACCEPTED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_a, user_b),
  CHECK (user_a < user_b)
);

CREATE TABLE follows (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  creator_id uuid NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, creator_id)
);
CREATE INDEX follows_creator_idx ON follows (creator_id);

CREATE TABLE favorites (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('FAVORITE','SAVED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, game_id, kind)
);

CREATE TABLE blocks (
  blocker_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

CREATE TABLE chat_messages (
  id serial PRIMARY KEY,
  room_id uuid NOT NULL REFERENCES game_rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 300),
  hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX chat_room_idx ON chat_messages (room_id, id);

CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx ON notifications (user_id, created_at DESC);

CREATE TABLE player_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES users(id),
  target_type text NOT NULL CHECK (target_type IN ('USER','GAME','CHAT_MESSAGE')),
  target_id text NOT NULL,
  reason text NOT NULL CHECK (reason IN ('HARASSMENT','CHEATING','INAPPROPRIATE','SPAM','BROKEN_GAME','OTHER')),
  details text NOT NULL DEFAULT '',
  snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','RESOLVED','DISMISSED')),
  resolved_by uuid REFERENCES users(id),
  resolution text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX player_reports_status_idx ON player_reports (status, created_at);

CREATE TABLE moderation_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_user_id uuid NOT NULL REFERENCES users(id),
  admin_id uuid NOT NULL REFERENCES users(id),
  action text NOT NULL CHECK (action IN ('WARN','RESTRICT','SUSPEND','RESTORE')),
  reason text NOT NULL,
  report_id uuid REFERENCES player_reports(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE appeals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id),
  moderation_action_id uuid REFERENCES moderation_actions(id),
  message text NOT NULL CHECK (char_length(message) BETWEEN 10 AND 1000),
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','UPHELD','OVERTURNED')),
  decision_note text,
  decided_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Eligibility: no identity provider is integrated yet, so records stay UNVERIFIED in production.
CREATE TABLE eligibility_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('AGE','IDENTITY','LOCATION')),
  status text NOT NULL DEFAULT 'UNVERIFIED' CHECK (status IN ('UNVERIFIED','VERIFIED','REJECTED')),
  provider text,
  jurisdiction text,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, kind)
);

-- Prize tables are locked to simulation by constraints. Lifting them requires a reviewed migration after legal clearance.
CREATE TABLE prize_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL REFERENCES games(id),
  jurisdiction text NOT NULL,
  description text NOT NULL,
  enabled boolean NOT NULL DEFAULT false CHECK (enabled = false),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE prize_ledger_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id),
  session_id uuid REFERENCES game_sessions(id),
  amount_cents int NOT NULL,
  currency text NOT NULL DEFAULT 'EUR',
  kind text NOT NULL,
  simulated boolean NOT NULL DEFAULT true CHECK (simulated = true),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE creator_fund_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period text NOT NULL UNIQUE CHECK (period ~ '^[0-9]{4}-[0-9]{2}$'),
  config jsonb NOT NULL,
  margin jsonb NOT NULL,
  fund_cents int NOT NULL,
  total_points int NOT NULL,
  steps jsonb NOT NULL,
  simulated boolean NOT NULL DEFAULT true,
  computed_by uuid REFERENCES users(id),
  computed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE creator_points (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id uuid NOT NULL REFERENCES creator_fund_periods(id) ON DELETE CASCADE,
  creator_id uuid NOT NULL REFERENCES creators(id),
  game_id uuid NOT NULL REFERENCES games(id),
  points int NOT NULL CHECK (points >= 0),
  UNIQUE (period_id, game_id)
);
CREATE TABLE creator_statements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id uuid NOT NULL REFERENCES creator_fund_periods(id) ON DELETE CASCADE,
  creator_id uuid NOT NULL REFERENCES creators(id),
  points int NOT NULL,
  payout_cents int NOT NULL CHECK (payout_cents >= 0),
  calculation jsonb NOT NULL,
  status text NOT NULL DEFAULT 'ISSUED' CHECK (status IN ('ISSUED','DISPUTED','CONFIRMED')),
  dispute_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (period_id, creator_id)
);

CREATE TABLE audit_logs (
  id serial PRIMARY KEY,
  actor_id uuid REFERENCES users(id),
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_created_idx ON audit_logs (created_at DESC);

CREATE TABLE analytics_events (
  id serial PRIMARY KEY,
  event text NOT NULL,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  game_id uuid REFERENCES games(id) ON DELETE CASCADE,
  props jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX analytics_game_idx ON analytics_events (game_id, event, created_at);

CREATE TABLE platform_config (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_by uuid REFERENCES users(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);
