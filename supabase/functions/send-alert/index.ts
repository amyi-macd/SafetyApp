import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { formatFinishTime, messages, normalizePhone } from "../_shared/messages.ts";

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
// The "inspection started" texts can only be sent this soon after check-in.
const STARTED_WINDOW_MS = 10 * 60 * 1000;
// The "checked out" text can only be sent this soon after check-out.
const CHECKED_OUT_WINDOW_MS = 10 * 60 * 1000;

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

    const { type, sessionId, timeZone } = await req.json();

    if (!type || !sessionId) {
      return json({ error: "type and sessionId are required" }, 400);
    }

    const { data: session, error: sessionError } = await supabase
      .from("sessions")
      .select(
        "id, address, check_in_time, check_out_time, timer_minutes, status, agents(user_id, name, phone, emergency_contact_name, emergency_contact_phone)"
      )
      .eq("id", sessionId)
      .maybeSingle();

    const agent = session?.agents as any;

    // Same response whether the session doesn't exist or belongs to someone
    // else, so session ids can't be probed.
    if (sessionError || !session || !agent || agent.user_id !== user.id) {
      return json({ error: "session not found" }, 404);
    }

    const address = session.address || "the property";
    const agentName = agent.name || "Your contact";

    // "Checked out" text to the emergency contact: once per session, right
    // after the agent stops their timer.
    if (type === "checked_out") {
      if (session.status !== "completed" || !session.check_out_time) {
        return json({ error: "session has not been checked out" }, 409);
      }
      const checkOut = parseServerTime(session.check_out_time);
      if (Date.now() - checkOut > CHECKED_OUT_WINDOW_MS) {
        return json({ error: "too late to send check-out message" }, 409);
      }

      const { data: sentAlerts } = await supabase
        .from("alerts")
        .select("alert_type")
        .eq("session_id", session.id)
        .in("alert_type", ["checked_out_sent", "expired"]);
      const sent = new Set((sentAlerts ?? []).map((a: { alert_type: string }) => a.alert_type));
      if (sent.has("checked_out_sent")) {
        return json({ error: "check-out message already sent" }, 409);
      }
      await supabase.from("alerts").insert({
        session_id: session.id,
        alert_type: "checked_out_sent",
        sent_at: new Date().toISOString(),
      });

      const emergencySMS = await sendSMS(
        agent.emergency_contact_phone,
        messages.checkedOutEmergency(
          agentName,
          address,
          formatFinishTime(checkOut, timeZone),
          sent.has("expired")
        )
      );
      return json({ emergencySMS });
    }

    if (!ACTIVE_STATUSES.includes(session.status)) {
      return json({ error: "session is not active" }, 409);
    }

    const checkIn = parseServerTime(session.check_in_time);
    const timerMinutes = session.timer_minutes || 30;
    const expiresAt = checkIn + timerMinutes * 60_000;

    // "Inspection started" texts: once per session, right after check-in.
    if (type === "started") {
      if (Date.now() - checkIn > STARTED_WINDOW_MS) {
        return json({ error: "too late to send start messages" }, 409);
      }

      const { count } = await supabase
        .from("alerts")
        .select("id", { count: "exact", head: true })
        .eq("session_id", session.id)
        .eq("alert_type", "started_sent");
      if ((count ?? 0) > 0) {
        return json({ error: "start messages already sent" }, 409);
      }
      await supabase.from("alerts").insert({
        session_id: session.id,
        alert_type: "started_sent",
        sent_at: new Date().toISOString(),
      });

      const finishTime = formatFinishTime(expiresAt, timeZone);
      const agentSMS = await sendSMS(
        agent.phone,
        messages.startedAgent(address, timerMinutes, finishTime)
      );
      const emergencySMS = await sendSMS(
        agent.emergency_contact_phone,
        messages.startedEmergency(agentName, address, timerMinutes, finishTime)
      );
      return json({ agentSMS, emergencySMS });
    }

    // Warning / expiry: only once the timer has actually reached that point, so
    // the endpoint can't be used to fire arbitrary texts on demand.
    const dueAt = type === "warning" ? expiresAt - WARNING_MS : expiresAt;
    if (Date.now() + CLOCK_SLACK_MS < dueAt) {
      return json({ error: "alert is not due yet" }, 409);
    }

    const minutesInside = Math.max(
      1,
      Math.round((Date.now() - checkIn) / 60000)
    );

    if (type === "warning") {
      const agentSMS = await sendSMS(agent.phone, messages.warningAgent(address));
      return json({ agentSMS });
    }

    if (type === "expired") {
      const emergencySMS = await sendSMS(
        agent.emergency_contact_phone,
        messages.expiredEmergency(agentName, address, minutesInside)
      );
      const agentSMS = await sendSMS(agent.phone, messages.expiredAgent(address));
      return json({ emergencySMS, agentSMS });
    }

    return json({ error: `unknown alert type: ${type}` }, 400);
  } catch (err) {
    console.error("send-alert error:", err);
    return json({ error: String(err) }, 500);
  }
});
