CREATE TABLE IF NOT EXISTS rng_saves (
  account text PRIMARY KEY,
  version text NOT NULL,
  core text NOT NULL
);
CREATE TABLE IF NOT EXISTS rng_pages (
  account text REFERENCES rng_saves ON DELETE CASCADE,
  name text NOT NULL,
  block bigint NOT NULL,
  page jsonb NOT NULL,
  PRIMARY KEY (account, name, block)
);
CREATE TABLE IF NOT EXISTS rng_uploads (
  account text NOT NULL,
  version text NOT NULL,
  part integer NOT NULL,
  pages jsonb NOT NULL,
  created timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account, version, part)
);
CREATE TABLE IF NOT EXISTS rng_active_clients (
  account text PRIMARY KEY,
  login text NOT NULL,
  client text NOT NULL,
  tab text NOT NULL,
  expires timestamptz NOT NULL
);
