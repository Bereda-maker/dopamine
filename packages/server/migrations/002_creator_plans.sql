-- Creator plans (Free / Premium) and prompt generation history.
-- Plans only gate creator tools. They have no effect on ranking, the creator fund or review order.

CREATE TABLE creator_subscriptions (
  creator_id uuid PRIMARY KEY REFERENCES creators(id) ON DELETE CASCADE,
  plan text NOT NULL DEFAULT 'FREE' CHECK (plan IN ('FREE','PREMIUM')),
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','CANCELED')),
  source text NOT NULL DEFAULT 'DEFAULT' CHECK (source IN ('DEFAULT','TEST','ADMIN','PROVIDER')),
  started_at timestamptz NOT NULL DEFAULT now(),
  current_period_end timestamptz,
  canceled_at timestamptz
);

CREATE TABLE prompt_generations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
  template_id text,
  difficulty text NOT NULL CHECK (difficulty IN ('EASY','STANDARD','HARD','EXPERT')),
  prompt text NOT NULL,
  ok boolean NOT NULL,
  provider text NOT NULL,
  prompt_version text NOT NULL,
  input_tokens int NOT NULL DEFAULT 0,
  output_tokens int NOT NULL DEFAULT 0,
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX prompt_generations_quota_idx ON prompt_generations (creator_id, created_at) WHERE ok;
