import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const twilioAccountSid = Deno.env.get("TWILIO_ACCOUNT_SID")!;
const twilioAuthToken = Deno.env.get("TWILIO_AUTH_TOKEN")!;
const twilioPhoneNumber = Deno.env.get("TWILIO_PHONE_NUMBER")!;

const supabase = createClient(supabaseUrl, serviceKey);

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// Twilio needs E.164 numbers. Assume Australian numbers when no country code.
function normalizePhone(raw: string): string {
  const p = (raw || "").replace(/[^\d+]/g, "");
  if (!p) return "";
  if (p.startsWith("+")) return p;
  if (p.startsWith("0")) return "+61" + p.slice(1);
  if (p.startsWith("61")) return "+" + p;
  return p;
}

async function sendSMS(to: string, body: string) {
  const dest = normalizePhone(to);
  if (!dest) return { success: false, error: "no phone number on file" };

  const credentials = btoa(`${twilioAccountSid}:${twilioAuthToken}`);

  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${twilioAccountSid}/Messages.json`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        From: twilioPhoneNumber,
        To: dest,
        Body: body,
      }).toString(),
    }
  );

  const data = await response.json();
  console.log("Twilio response:", JSON.stringify(data));

  if (!response.ok) {
    return { success: false, error: data.message ?? data };
  }
  return { success: true, sid: data.sid };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const ACTIVE_STATUSES = ["active", "warning_1", "alerted"];
const WARNING_MS = 5 * 60 * 1000;
// Allow for small clock differences between the phone and the server.
const CLOCK_SLACK_MS = 90 * 1000;

// Session timestamps are stored without a time zone but are UTC.
function parseServerTime(ts: string): number {
  const hasZone = /(z|[+-]\d{2}:?\d{2})$/i.test(ts.trim());
  return new Date(hasZone ? ts : `${ts}Z`).getTime();
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // Only a signed-in agent may trigger alerts, and only for their own session.
    const token = (req.headers.get("Authorization") ?? "").replace(
      /^Bearer\s+/i,
      ""
    );
    const { data: authData, error: authError } = token
      ? await supabase.auth.getUser(token)
      : { data: { user: null }, error: null };
    const user = authData?.user;
    if (authError || !user) {
      return json({ error: "not signed in" }, 401);
    }

    const { type, sessionId } = await req.json();

    if (!type || !sessionId) {
      return json({ error: "type and sessionId are required" }, 400);
    }

    const { data: session, error: sessionError } = await supabase
      .from("sessions")
      .select(
        "id, address, check_in_time, timer_minutes, status, agents(user_id, name, phone, emergency_contact_name, emergency_contact_phone)"
      )
      .eq("id", sessionId)
      .maybeSingle();

    const agent = session?.agents as any;

    // Same response whether the session doesn't exist or belongs to someone
    // else, so session ids can't be probed.
    if (sessionError || !session || !agent || agent.user_id !== user.id) {
      return json({ error: "session not found" }, 404);
    }

    if (!ACTIVE_STATUSES.includes(session.status)) {
      return json({ error: "session is not active" }, 409);
    }

    // Only send once the timer has actually reached the relevant point, so the
    // endpoint can't be used to fire arbitrary texts on demand.
    const checkIn = parseServerTime(session.check_in_time);
    const expiresAt = checkIn + (session.timer_minutes || 30) * 60_000;
    const dueAt = type === "warning" ? expiresAt - WARNING_MS : expiresAt;
    if (Date.now() + CLOCK_SLACK_MS < dueAt) {
      return json({ error: "alert is not due yet" }, 409);
    }

    const address = session.address || "the property";
    const agentName = agent.name || "Your contact";
    const minutesInside = Math.max(
      1,
      Math.round((Date.now() - checkIn) / 60000)
    );

    if (type === "warning") {
      const agentSMS = await sendSMS(
        agent.phone,
        `TWB Safety: Time is almost up at ${address}. Are you still safe, or do you need more time? Open the app to add 10 minutes or check out.`
      );
      return json({ agentSMS });
    }

    if (type === "expired") {
      const emergencySMS = await sendSMS(
        agent.emergency_contact_phone,
        `TWB Safety: ${agentName} has been at ${address} for ${minutesInside} minutes and their inspection timer has run out. Please check up on them now. If you can't reach them, call 000.`
      );
      const agentSMS = await sendSMS(
        agent.phone,
        `TWB Safety: Your emergency contact has been contacted because your timer ran out at ${address}. Please respond if you are safe — open the app and tap "I'm safe".`
      );
      return json({ emergencySMS, agentSMS });
    }

    return json({ error: `unknown alert type: ${type}` }, 400);
  } catch (err) {
    console.error("send-alert error:", err);
    return json({ error: String(err) }, 500);
  }
});
