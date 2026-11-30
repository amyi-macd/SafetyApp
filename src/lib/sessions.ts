import { sendInspectionAlert } from './alerts';
import { ensureSignedIn, supabase } from './supabase';

export type SessionRow = {
  id: string;
  address: string;
  agent_id: string | null;
  timer_minutes: number;
  status: string;
  check_in_time: string;
  check_out_time: string | null;
};

// Statuses that mean "this inspection is still going".
export const ACTIVE_STATUSES = ['active', 'warning_1', 'alerted'];

// The signed-in agent's profile id (RLS scopes `agents` to their own row).
export async function getAgentId(): Promise<string | null> {
  const userId = await ensureSignedIn();
  if (!userId) return null;

  const { data, error } = await supabase
    .from('agents')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle();

  if (error || !data) return null;
  return data.id;
}

export async function createSession(
  address: string,
  timerMinutes: number = 30
) {
  console.log('Creating session for:', address);

  const agentId = await getAgentId();
  if (!agentId) {
    console.error('Error creating session: no agent profile for this device');
    return null;
  }

  const { data, error } = await supabase
    .from('sessions')
    .insert({
      address,
      agent_id: agentId,
      timer_minutes: timerMinutes,
      status: 'active',
      check_in_time: new Date().toISOString(),
    })
    .select()
    .single();

  if (error) {
    console.error('Error creating session:', JSON.stringify(error));
    return null;
  }

  console.log('Session created:', data);
  return data as SessionRow;
}

export async function getSession(sessionId: string) {
  await ensureSignedIn();
  const { data, error } = await supabase
    .from('sessions')
    .select('*')
    .eq('id', sessionId)
    .single();

  if (error) {
    console.error('Error loading session:', JSON.stringify(error));
    return null;
  }
  return data as SessionRow;
}

// The most recent still-running inspection (within the last 12 hours).
export async function getActiveSession() {
  await ensureSignedIn();
  const cutoff = new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString();

  const { data, error } = await supabase
    .from('sessions')
    .select('*')
    .in('status', ACTIVE_STATUSES)
    .gte('check_in_time', cutoff)
    .order('check_in_time', { ascending: false })
    .limit(1);

  if (error) {
    console.error('Error loading active session:', JSON.stringify(error));
    return null;
  }
  return (data?.[0] as SessionRow) ?? null;
}

// Supabase stores check-in / check-out times in a `timestamp without time zone`
// column, so PostgREST returns them with no offset (e.g. "2026-09-01T00:40:45.606").
// Those values are UTC. Without forcing UTC here, `new Date()` on a device in a
// non-UTC zone parses them as local time, and the timer reads as hours overdue
// the instant a session starts (firing the expiry SMS immediately).
export function parseServerTime(ts: string): number {
  const hasZone = /(z|[+-]\d{2}:?\d{2})$/i.test(ts.trim());
  return new Date(hasZone ? ts : `${ts}Z`).getTime();
}

// Wall-clock deadline for a session, derived from check-in + timer length.
export function sessionEndsAt(session: {
  check_in_time: string;
  timer_minutes: number;
}) {
  return (
    parseServerTime(session.check_in_time) +
    (session.timer_minutes || 30) * 60_000
  );
}

export async function updateSession(
  sessionId: string,
  updates: { status?: string; check_out_time?: string }
) {
  await ensureSignedIn();
  const { data, error } = await supabase
    .from('sessions')
    .update(updates)
    .eq('id', sessionId)
    .select()
    .single();

  if (error) {
    console.error('Error updating session:', JSON.stringify(error));
    return null;
  }

  return data as SessionRow;
}

// End an inspection safely (normal check-out, or "I'm safe" after an alert),
// then text the emergency contact that the agent has stopped their timer and
// left the property. The text is sent in the background so check-out is never
// held up by the network.
export async function endSession(sessionId: string) {
  const row = await updateSession(sessionId, {
    status: 'completed',
    check_out_time: new Date().toISOString(),
  });
  if (row) sendInspectionAlert('checked_out', sessionId);
  return row;
}

export async function extendSession(
  session: { id: string; check_in_time: string; timer_minutes: number },
  extraMinutes: number = 10
) {
  await ensureSignedIn();
  // Clear any warning/expiry alerts already logged so the server backstop
  // re-evaluates the session against the new, longer timer.
  await supabase
    .from('alerts')
    .delete()
    .eq('session_id', session.id)
    .in('alert_type', ['warning_sent', 'expired']);

  // "Add 10 minutes" = 10 minutes on top of whatever time is left right now,
  // so the new deadline matches whether the timer is still running or overdue.
  const elapsedMinutes = Math.ceil(
    (Date.now() - parseServerTime(session.check_in_time)) / 60_000
  );
  const newTimerMinutes =
    Math.max(session.timer_minutes, elapsedMinutes) + extraMinutes;

  const { data, error } = await supabase
    .from('sessions')
    .update({ timer_minutes: newTimerMinutes, status: 'active' })
    .eq('id', session.id)
    .select()
    .single();

  if (error) {
    console.error('Error extending session:', JSON.stringify(error));
    return null;
  }

  return data as SessionRow;
}

export async function hasAlert(sessionId: string, alertType: string) {
  await ensureSignedIn();
  const { count, error } = await supabase
    .from('alerts')
    .select('id', { count: 'exact', head: true })
    .eq('session_id', sessionId)
    .eq('alert_type', alertType);

  if (error) {
    console.error('Error checking alert:', JSON.stringify(error));
    return false;
  }
  return (count ?? 0) > 0;
}

export async function createAlert(
  sessionId: string,
  alertType: string
) {
  await ensureSignedIn();
  const { error } = await supabase
    .from('alerts')
    .insert({
      session_id: sessionId,
      alert_type: alertType,
      sent_at: new Date().toISOString(),
    });

  if (error) {
    console.error('Error creating alert:', JSON.stringify(error));
  }
}
