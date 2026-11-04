import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const twilioAccountSid = Deno.env.get('TWILIO_ACCOUNT_SID')!;
const twilioAuthToken = Deno.env.get('TWILIO_AUTH_TOKEN')!;
const twilioPhoneNumber = Deno.env.get('TWILIO_PHONE_NUMBER')!;

const supabase = createClient(supabaseUrl, supabaseKey);

// Send SMS via Twilio
async function sendSMS(to: string, message: string) {
  const credentials = btoa(`${twilioAccountSid}:${twilioAuthToken}`);
  
  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${twilioAccountSid}/Messages.json`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${credentials}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        From: twilioPhoneNumber,
        To: to,
        Body: message,
      }).toString(),
    }
  );

  const data = await response.json();
  
  if (!response.ok) {
    console.error('Twilio error:', JSON.stringify(data));
    return false;
  }
  
  console.log('SMS sent to:', to);
  return true;
}

// Get agent details for a session
async function getAgentForSession(sessionId: string) {
  const { data, error } = await supabase
    .from('sessions')
    .select('agent_id, address, agents(name, phone, emergency_contact_name, emergency_contact_phone)')
    .eq('id', sessionId)
    .single();

  if (error) {
    console.error('Error fetching agent:', error);
    return null;
  }

  return data;
}

// Backstop for the in-app timer: runs on a schedule (every minute) and sends the
// same SMS alerts even if the agent's app was closed or their phone was locked.
// It stays in sync with the app by sharing the `warning_sent` / `expired` alert
// types, so an alert is never sent twice.
//
// Only the pg_cron job may call this: it must send the shared CRON_SECRET in the
// `x-cron-secret` header (stored in Supabase Vault on the database side).
const cronSecret = Deno.env.get('CRON_SECRET');

function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  const provided = req.headers.get('x-cron-secret') ?? '';
  if (!cronSecret || !timingSafeEqual(provided, cronSecret)) {
    return new Response('Unauthorized', { status: 401 });
  }

  console.log('Session monitor running...');

  const now = Date.now();

  const { data: sessions, error } = await supabase
    .from('sessions')
    .select('id, address, check_in_time, timer_minutes, agent_id, status')
    .in('status', ['active', 'warning_1', 'alerted']);

  if (error) {
    console.error('Error fetching sessions:', error);
    return new Response('Error', { status: 500 });
  }

  let processed = 0;

  for (const session of sessions ?? []) {
    const checkIn = new Date(session.check_in_time).getTime();
    const timerMinutes = session.timer_minutes ?? 30;
    const expiresAt = checkIn + timerMinutes * 60 * 1000;
    const warnAt = expiresAt - 5 * 60 * 1000;

    if (now < warnAt) continue; // still plenty of time left
    if (now - checkIn > 6 * 60 * 60 * 1000) continue; // stale/abandoned session

    const agentData = await getAgentForSession(session.id);
    const agent = agentData?.agents as any;
    const address = session.address || 'the property';

    const { data: alerts } = await supabase
      .from('alerts')
      .select('alert_type')
      .eq('session_id', session.id);
    const sent = new Set((alerts ?? []).map((a: { alert_type: string }) => a.alert_type));

    // Stage 1: "time is almost up" warning to the agent.
    if (now < expiresAt && !sent.has('warning_sent')) {
      console.log('Sending warning for session:', session.id);

      if (agent?.phone) {
        await sendSMS(
          agent.phone,
          `TWB Safety: Time is almost up at ${address}. Are you still safe, or do you need more time? Open the app to add 10 minutes or check out.`
        );
      }

      await supabase.from('alerts').insert({
        session_id: session.id,
        alert_type: 'warning_sent',
        sent_at: new Date().toISOString(),
      });
      await supabase
        .from('sessions')
        .update({ status: 'warning_1' })
        .eq('id', session.id);
      processed++;
      continue;
    }

    // Stage 2: timer ran out with no response -> notify the emergency contact.
    if (now >= expiresAt && !sent.has('expired')) {
      console.log('Sending expiry alert for session:', session.id);

      const minutesInside = Math.max(1, Math.round((now - checkIn) / 60000));

      if (agent?.emergency_contact_phone) {
        await sendSMS(
          agent.emergency_contact_phone,
          `TWB Safety: ${agent?.name || 'An agent'} has been at ${address} for ${minutesInside} minutes and their inspection timer has run out. Please check up on them now. If you can't reach them, call 000.`
        );
      }
      if (agent?.phone) {
        await sendSMS(
          agent.phone,
          `TWB Safety: Your emergency contact has been contacted because your timer ran out at ${address}. Please respond if you are safe — open the app and tap "I'm safe".`
        );
      }

      await supabase.from('alerts').insert({
        session_id: session.id,
        alert_type: 'expired',
        sent_at: new Date().toISOString(),
      });
      await supabase
        .from('sessions')
        .update({ status: 'alerted' })
        .eq('id', session.id);
      processed++;
    }
  }

  return new Response(
    JSON.stringify({ processed, timestamp: new Date().toISOString() }),
    { headers: { 'Content-Type': 'application/json' } }
  );
});