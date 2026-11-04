-- Lock every public table down with Row-Level Security.
--
-- Each phone signs in to Supabase Auth (anonymous sign-in), and an agent's
-- profile row is owned by that auth user via `agents.user_id`. Policies then
-- scope every table to the signed-in agent:
--   agents       -> the row whose user_id is the caller
--   sessions     -> sessions belonging to the caller's agent row
--   inspections  -> inspections belonging to the caller's agent row
--   alerts       -> alerts on the caller's sessions
--
-- The edge functions use the service-role key, which bypasses RLS, so the
-- SMS backstop keeps working unchanged.

-- 1. Tie agent profiles to an auth user -------------------------------------

alter table public.agents
  add column if not exists user_id uuid
    unique
    references auth.users (id) on delete cascade
    default auth.uid();

-- The app no longer asks for an email address; identity comes from auth.
alter table public.agents alter column email drop not null;

-- Indexes used by the policies below.
create index if not exists sessions_agent_id_idx on public.sessions (agent_id);
create index if not exists inspections_agent_id_idx on public.inspections (agent_id);
create index if not exists alerts_session_id_idx on public.alerts (session_id);

-- 2. Enable RLS ---------------------------------------------------------------

alter table public.agents      enable row level security;
alter table public.sessions    enable row level security;
alter table public.inspections enable row level security;
alter table public.alerts      enable row level security;

-- Signed-out requests (the bare anon key) get nothing at all.
revoke all on public.agents, public.sessions, public.inspections, public.alerts
  from anon;

-- 3. Policies -----------------------------------------------------------------

-- agents: an agent can only see and edit their own profile.
drop policy if exists "agents: own row select" on public.agents;
create policy "agents: own row select" on public.agents
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "agents: own row insert" on public.agents;
create policy "agents: own row insert" on public.agents
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "agents: own row update" on public.agents;
create policy "agents: own row update" on public.agents
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- sessions: only sessions attached to the caller's agent row.
drop policy if exists "sessions: own agent" on public.sessions;
create policy "sessions: own agent" on public.sessions
  for all to authenticated
  using (
    agent_id in (select a.id from public.agents a where a.user_id = (select auth.uid()))
  )
  with check (
    agent_id in (select a.id from public.agents a where a.user_id = (select auth.uid()))
  );

-- inspections: same ownership rule as sessions.
drop policy if exists "inspections: own agent" on public.inspections;
create policy "inspections: own agent" on public.inspections
  for all to authenticated
  using (
    agent_id in (select a.id from public.agents a where a.user_id = (select auth.uid()))
  )
  with check (
    agent_id in (select a.id from public.agents a where a.user_id = (select auth.uid()))
  );

-- alerts: only alerts on the caller's own sessions.
drop policy if exists "alerts: own sessions" on public.alerts;
create policy "alerts: own sessions" on public.alerts
  for all to authenticated
  using (
    session_id in (
      select s.id
      from public.sessions s
      join public.agents a on a.id = s.agent_id
      where a.user_id = (select auth.uid())
    )
  )
  with check (
    session_id in (
      select s.id
      from public.sessions s
      join public.agents a on a.id = s.agent_id
      where a.user_id = (select auth.uid())
    )
  );

-- 4. Session-monitor cron ---------------------------------------------------
--
-- The monitor now requires a shared secret (CRON_SECRET) instead of accepting
-- any caller. The secret lives in Vault under `session_monitor_cron_secret`
-- (created out-of-band so it never lands in git) and must match the
-- CRON_SECRET edge-function secret.

-- An older duplicate job also hit the monitor every minute; remove it so
-- alerts can't be processed twice concurrently.
select cron.unschedule('session-monitor-cron')
where exists (select 1 from cron.job where jobname = 'session-monitor-cron');

select cron.unschedule('session-monitor-every-minute')
where exists (select 1 from cron.job where jobname = 'session-monitor-every-minute');

select cron.schedule(
  'session-monitor-every-minute',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://lwkccijmxdwvlzsbnhkc.supabase.co/functions/v1/session-monitor',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (
        select decrypted_secret
        from vault.decrypted_secrets
        where name = 'session_monitor_cron_secret'
      )
    ),
    body := '{}'::jsonb
  );
  $$
);
