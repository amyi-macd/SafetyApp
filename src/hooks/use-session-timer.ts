import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

// How long before the timer ends we send the "time is almost up" warning.
export const WARNING_SECONDS = 5 * 60;

function remainingFrom(endsAt: number | null) {
  if (endsAt == null) return 0;
  return Math.max(0, Math.round((endsAt - Date.now()) / 1000));
}

/**
 * Countdown driven entirely by a wall-clock deadline (`endsAt`, in ms).
 *
 * Because the remaining time is always recomputed from `endsAt` — on every tick
 * and whenever the app returns to the foreground — backgrounding the app (which
 * suspends JS timers) never loses time, and the screen can be left and re-opened
 * without the timer drifting.
 *
 * `onWarning` fires once when the remaining time crosses 5 minutes, `onExpire`
 * once when it hits zero. Re-opening the screen mid-inspection re-fires whichever
 * threshold has already passed so the UI can show the right state.
 */
export function useSessionTimer(
  endsAt: number | null,
  onExpire: () => void,
  onWarning?: () => void
) {
  const [secondsRemaining, setSecondsRemaining] = useState(() =>
    remainingFrom(endsAt)
  );

  const onExpireRef = useRef(onExpire);
  const onWarningRef = useRef(onWarning);
  onExpireRef.current = onExpire;
  onWarningRef.current = onWarning;

  useEffect(() => {
    // Re-arm the callbacks whenever the deadline changes (initial load, or an
    // extension pushing it out).
    let warningFired = false;
    let expiredFired = false;

    if (endsAt == null) {
      setSecondsRemaining(0);
      return;
    }

    const recalculate = () => {
      const remaining = remainingFrom(endsAt);
      setSecondsRemaining(remaining);

      if (!warningFired && remaining <= WARNING_SECONDS) {
        warningFired = true;
        if (remaining > 0) onWarningRef.current?.();
      }
      if (!expiredFired && remaining <= 0) {
        expiredFired = true;
        onExpireRef.current();
      }
    };

    recalculate();
    const interval = setInterval(recalculate, 1000);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") recalculate();
    });

    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, [endsAt]);

  const minutes = Math.floor(secondsRemaining / 60);
  const seconds = secondsRemaining % 60;
  const display = `${String(minutes).padStart(2, "0")}:${String(
    seconds
  ).padStart(2, "0")}`;

  return {
    display,
    secondsRemaining,
    isRunning: endsAt != null && secondsRemaining > 0,
    warningActive: endsAt != null && secondsRemaining <= WARNING_SECONDS,
  };
}
