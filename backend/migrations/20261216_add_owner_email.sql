ALTER TABLE salon_settings
ADD COLUMN IF NOT EXISTS owner_email text;

CREATE TABLE IF NOT EXISTS password_resets (
  id bigserial PRIMARY KEY,
  salon_id bigint NOT NULL REFERENCES salon_settings(id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  used boolean NOT NULL DEFAULT false,
  attempts integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS password_resets_salon_active_idx
ON password_resets (salon_id, used, expires_at, id DESC);
