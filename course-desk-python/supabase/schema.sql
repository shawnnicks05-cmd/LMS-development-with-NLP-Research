create table if not exists public.demo_workspaces (
  id uuid primary key,
  revision bigint not null default 0,
  snapshot jsonb not null
);

alter table public.demo_workspaces enable row level security;
revoke all on public.demo_workspaces from public, anon, authenticated;
grant select, insert, update on public.demo_workspaces to service_role;
