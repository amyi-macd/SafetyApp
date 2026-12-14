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
