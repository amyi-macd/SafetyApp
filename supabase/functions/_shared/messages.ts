// SMS wording shared by send-alert (triggered by the app) and session-monitor
// (the every-minute backstop), so both always send identical messages.

const APP_NAME = "Inspection Safety";

// Twilio needs E.164 numbers. Assume Australian numbers when no country code.
export function normalizePhone(raw: string | null | undefined): string {
  const p = (raw || "").replace(/[^\d+]/g, "");
  if (!p) return "";
  if (p.startsWith("+")) return p;
  if (p.startsWith("0")) return "+61" + p.slice(1);
  if (p.startsWith("61")) return "+" + p;
  return p;
}

// Format a deadline like "2:45 pm" in the agent's time zone. Returns "" if the
// time zone is missing or not a real IANA zone, so the message just omits it.
export function formatFinishTime(ms: number, timeZone?: string | null): string {
  if (!timeZone) return "";
  try {
    return new Intl.DateTimeFormat("en-AU", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone,
    }).format(new Date(ms));
  } catch {
    return "";
  }
}

function timerText(minutes: number, finishTime: string) {
  const length = `${minutes} minute${minutes === 1 ? "" : "s"}`;
  return finishTime ? `${length} (until ${finishTime})` : length;
}

export const messages = {
  startedAgent: (address: string, minutes: number, finishTime: string) =>
    `${APP_NAME}: Your inspection at ${address} has started. Your safety timer is set for ${timerText(minutes, finishTime)}. Your emergency contact will be texted if you don't check out in time.`,

  startedEmergency: (
    agentName: string,
    address: string,
    minutes: number,
    finishTime: string
  ) =>
    `${APP_NAME}: ${agentName} has started an inspection at ${address} with a safety timer set for ${timerText(minutes, finishTime)}. You're their emergency contact — we'll text you if they don't check out in time.`,

  warningAgent: (address: string) =>
    `${APP_NAME}: Time is almost up at ${address}. Are you still safe, or do you need more time? Open the app to add 10 minutes or check out.`,

  expiredEmergency: (agentName: string, address: string, minutesInside: number) =>
    `${APP_NAME}: ${agentName} has been at ${address} for ${minutesInside} minutes and their inspection timer has run out. Please check up on them now.`,

  // Sent when the agent stops their timer. If the emergency contact was already
  // told to check on them, say clearly that they don't need to any more.
  checkedOutEmergency: (
    agentName: string,
    address: string,
    checkOutTime: string,
    wasAlerted: boolean
  ) =>
    `${APP_NAME}: ${agentName} has finished their inspection at ${address}, stopped their safety timer and left the property${checkOutTime ? ` at ${checkOutTime}` : ""}. ${
      wasAlerted
        ? "They're safe, so you don't need to check on them any more."
        : "No need to do anything."
    }`,

  expiredAgent: (address: string) =>
    `${APP_NAME}: Your emergency contact has been contacted because your timer ran out at ${address}. Please respond if you are safe — open the app and tap "I'm safe".`,
};
