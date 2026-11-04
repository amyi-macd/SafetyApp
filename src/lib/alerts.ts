import { ensureSignedIn, supabase } from "./supabase";

export type AlertType = "warning" | "expired";

/**
 * Ask the Supabase edge function to send the SMS alerts for a session.
 *
 * - "warning"  -> texts the agent "time is almost up" 5 minutes before the timer ends.
 * - "expired"  -> texts the emergency contact to check on the agent, and texts the
 *                 agent to say their emergency contact has been notified.
 *
 * The request carries this device's sign-in token; the edge function checks the
 * session belongs to the signed-in agent and looks up their emergency contact.
 */
export async function sendInspectionAlert(type: AlertType, sessionId: string) {
  try {
    await ensureSignedIn();
    const { data, error } = await supabase.functions.invoke("send-alert", {
      body: { type, sessionId },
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
