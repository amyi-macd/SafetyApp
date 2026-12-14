// Lock Screen countdown (iOS Live Activity) for the running inspection.
//
// Everything here is best-effort: if Live Activities aren't available (Expo Go,
// Android, an older build without the native code, or the user turned them off
// in Settings) these functions quietly do nothing, so the inspection itself is
// never affected.

import { Platform } from "react-native";
import type { LiveActivity, LiveActivityFactory } from "expo-widgets";

import type { InspectionTimerProps } from "@/widgets/InspectionTimerActivity";
import { parseServerTime, sessionEndsAt } from "./sessionTime";
import type { SessionRow } from "./sessions";

type Status = InspectionTimerProps["status"];

let factory: LiveActivityFactory<InspectionTimerProps> | null | undefined;

// Loaded lazily: importing the widget module needs native code, and would
// crash Expo Go or an older build if it were imported at the top of a file.
function getFactory() {
  if (factory !== undefined) return factory;
  factory = null;
  if (Platform.OS !== "ios") return factory;
  try {
    factory = require("@/widgets/InspectionTimerActivity").default;
  } catch (err) {
    console.log("Live Activities unavailable:", String(err));
  }
  return factory;
}

function currentActivities(): LiveActivity<InspectionTimerProps>[] {
  try {
    return getFactory()?.getInstances() ?? [];
  } catch {
    return [];
  }
}

function propsFor(session: SessionRow, status: Status): InspectionTimerProps {
  return {
    street: (session.address || "Inspection").split(",")[0].trim(),
    startedAt: parseServerTime(session.check_in_time),
    endsAt: sessionEndsAt(session),
    status,
  };
}

/**
 * Show (or refresh) the Lock Screen countdown for this inspection. Starts a
 * new Live Activity if there isn't one, otherwise updates it — e.g. after
 * "Add 10 minutes" or when the warning/expiry stage changes.
 */
export async function showInspectionTimer(
  session: SessionRow,
  status: Status = "active",
) {
  const live = getFactory();
  if (!live) return;
  const props = propsFor(session, status);
  // After the timer ends iOS may dim the activity until the app updates it.
  const staleDate = new Date(props.endsAt);

  try {
    const [existing, ...extra] = currentActivities();
    // Only ever one inspection at a time.
    await Promise.all(extra.map((a) => a.end("immediate")));
    if (existing) {
      await existing.update(props, staleDate);
    } else {
      live.start(props, `safetyapp://session?sessionId=${session.id}`, staleDate);
    }
  } catch (err) {
    console.log("Could not show Lock Screen timer:", String(err));
  }
}

/** Remove the Lock Screen countdown (inspection ended or no longer running). */
export async function hideInspectionTimer() {
  try {
    await Promise.all(currentActivities().map((a) => a.end("immediate")));
  } catch (err) {
    console.log("Could not end Lock Screen timer:", String(err));
  }
}
