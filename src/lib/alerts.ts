import { ensureSignedIn, supabase } from "./supabase";

export type AlertType = "started" | "warning" | "expired" | "checked_out";

function deviceTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

/**
 * Ask the Supabase edge function to send the SMS alerts for a session.
 *
 * - "started"  -> texts the agent and the emergency contact that the inspection has
 *                 begun, with the address and how long the timer is set for.
 * - "warning"  -> texts the agent "time is almost up" 5 minutes before the timer ends.
 * - "expired"  -> texts the emergency contact to check on the agent, and texts the
 *                 agent to say their emergency contact has been notified.
 * - "checked_out" -> texts the emergency contact that the agent has stopped their
 *                 timer and left the property.
 *
 * The request carries this device's sign-in token; the edge function checks the
 * session belongs to the signed-in agent and looks up their emergency contact.
 */
export async function sendInspectionAlert(type: AlertType, sessionId: string) {
  try {
    await ensureSignedIn();
    const { data, error } = await supabase.functions.invoke("send-alert", {
      // The phone's time zone lets the server show the finish time in local time.
      body: { type, sessionId, timeZone: deviceTimeZone() },
    });

    if (error) {
      console.error(`Alert "${type}" failed:`, error.message);
      return { ok: false, result: { error: error.message } };
    }

    console.log(`Alert "${type}" result:`, JSON.stringify(data));
    return { ok: true, result: data };
  } catch (err) {
    console.error(`Failed to send "${type}" alert:`, err);
    return { ok: false, result: { error: String(err) } };
  }
}
