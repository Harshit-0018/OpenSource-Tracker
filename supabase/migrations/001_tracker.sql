create table public.trackers(
 id bigint primary key,
 session_hash text unique,
 credentials text,
 profile jsonb not null default '{}',
 notes jsonb not null default '{}',
 mail jsonb not null default '[]'
);
alter table public.trackers enable row level security;
revoke all on public.trackers from anon, authenticated;
grant all on public.trackers to service_role;
