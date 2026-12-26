alter table public.trackers
  add column if not exists revision bigint not null default 0,
  add column if not exists background_at timestamptz,
  add column if not exists auth_version bigint not null default 0;
