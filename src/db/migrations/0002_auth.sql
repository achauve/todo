-- Sign-in by a one-time code sent by email (docs/auth.md). Nothing here holds
-- an address, a code or a token in clear: the only account comes from the
-- environment and is known by an identifier computed from its address, codes
-- and tokens are stored hashed. These tables never reach a device.

-- One sign-in email: its code, valid for a short time, used once.
create table auth_challenges (
  id uuid primary key,
  -- Empty for an address that is not the one of the account: its code was
  -- never sent, and it can only run out of tries or expire.
  account_id uuid,
  code_hash text not null,
  attempts_left integer not null check (attempts_left >= 0),
  created_at timestamptz not null,
  expires_at timestamptz not null,
  consumed_at timestamptz
);

-- A signed-in browser: the cookie carries the token, the table its hash.
create table auth_sessions (
  id uuid primary key,
  account_id uuid not null,
  token_hash text not null unique,
  created_at timestamptz not null,
  last_seen_at timestamptz not null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  -- Disconnected from another device: the device empties itself when it next
  -- comes. Any other session that ended locks its device and loses nothing.
  wipe_requested boolean not null default false,
  -- Short codes the server draws from the request ("safari", "iphone",
  -- "unknown"), never the text of the browser nor a network address.
  device_browser text not null,
  device_system text not null,
  -- Runs from the home screen. Empty while the device has not said.
  device_installed boolean,
  -- The minute being counted, and the calls counted in it, for each of the
  -- two sync routes. Empty until the first call.
  push_minute_at timestamptz,
  push_count integer not null default 0,
  pull_minute_at timestamptz,
  pull_count integer not null default 0,
  constraint auth_sessions_wipe_only_revoked
    check (not wipe_requested or revoked_at is not null)
);

-- What limits the pace of sign-in: the requests for a code, by address, by
-- origin and by both, and the codes that opened no session, by origin. The
-- keys are keyed hashes, never the address or the network address itself.
create table auth_requests (
  kind text not null check (kind in ('address', 'origin', 'pair', 'failure')),
  key_hash text not null,
  requested_at timestamptz not null
);
create index auth_requests_key_idx
  on auth_requests (kind, key_hash, requested_at);
