-- Runs the session-monitor edge function every minute as a safety backstop:
-- it sends the "time is almost up" and "timer expired" SMS alerts even when the
-- agent's app is closed or their phone is locked.
--
-- Apply with:  supabase db push
-- (or paste into the Supabase dashboard SQL editor).

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Remove any previous schedule with this name before recreating it.
select cron.unschedule('session-monitor-every-minute')
where exists (
  select 1 from cron.job where jobname = 'session-monitor-every-minute'
);

select cron.schedule(
  'session-monitor-every-minute',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://lwkccijmxdwvlzsbnhkc.supabase.co/functions/v1/session-monitor',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx3a2NjaWpteGR3dmx6c2JuaGtjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODMzOTk2MTcsImV4cCI6MjA5ODk3NTYxN30.ioxvol3oBbmKnSKg_ClmE7UgsYIYyXxtbeq6-z1eGOA'
    ),
    body := '{}'::jsonb
  );
  $$
);
