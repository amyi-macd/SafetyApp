import { useSessionTimer } from "@/hooks/use-session-timer";
import { sendInspectionAlert } from "@/lib/alerts";
import {
  createAlert,
  createSession,
  endSession,
  extendSession,
  getSession,
  hasAlert,
  sessionEndsAt,
  SessionRow,
  updateSession,
} from "@/lib/sessions";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

type AlertStage = "none" | "warning" | "expired";

const ACTIVE_SESSION_KEY = "active_session_id";

export default function SessionScreen() {
  const params = useLocalSearchParams<{
    address?: string;
    durationMinutes?: string;
    sessionId?: string;
  }>();

  const router = useRouter();
  const [session, setSession] = useState<SessionRow | null>(null);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [alertStage, setAlertStage] = useState<AlertStage>("none");

  const sessionRef = useRef<SessionRow | null>(null);
  const checkedOutRef = useRef(false);

  function setActiveSession(row: SessionRow) {
    sessionRef.current = row;
    setSession(row);
    setEndsAt(sessionEndsAt(row));
  }

  // Load an existing inspection (resume) or create a new one.
  useEffect(() => {
    async function init() {
      let row: SessionRow | null = null;

      if (params.sessionId) {
        row = await getSession(params.sessionId);
      } else if (params.address) {
        row = await createSession(
          params.address,
          Number(params.durationMinutes) || 30,
        );
        if (row) {
          await AsyncStorage.setItem(ACTIVE_SESSION_KEY, row.id);
          // Text the agent and their emergency contact that the inspection began.
          sendInspectionAlert("started", row.id);
        }
      }

      if (!row) {
        Alert.alert("Error", "Could not load this inspection.", [
          { text: "OK", onPress: () => router.back() },
        ]);
        setLoading(false);
        return;
      }

      if (row.status === "completed") {
        await AsyncStorage.removeItem(ACTIVE_SESSION_KEY);
        Alert.alert(
          "Already checked out",
          "This inspection has already been completed.",
          [{ text: "OK", onPress: () => router.back() }],
        );
        setLoading(false);
        return;
      }

      setActiveSession(row);
      setLoading(false);
    }

    init();
  }, []);

  // --- Timer callbacks -------------------------------------------------------

  // Re-opening the screen after the warning/expiry already fired (e.g. you left
  // the session and came back) re-runs the timer's threshold check so the UI can
  // show the right state — but we only want the popup itself the first time each
  // threshold is crossed, not every time the screen remounts. `hasAlert` (backed
  // by the same "was the SMS already sent" row) is what lets us tell those apart.
  async function handleWarning() {
    setAlertStage("warning");

    const id = sessionRef.current?.id;
    if (!id || (await hasAlert(id, "warning_sent"))) return;

    await createAlert(id, "warning_sent");
    sendInspectionAlert("warning", id);

    Alert.alert(
      "Time is almost up",
      "We've texted you a reminder. Are you still safe, or do you need more time?",
      [
        { text: "Add 10 minutes", onPress: handleExtend },
        {
          text: "I'm safe — check out",
          style: "cancel",
          onPress: () => checkOut(),
        },
      ],
    );
  }

  async function handleExpire() {
    if (checkedOutRef.current) return;
    setAlertStage("expired");

    const id = sessionRef.current?.id;
    if (!id || (await hasAlert(id, "expired"))) return;

    await createAlert(id, "expired");
    await updateSession(id, { status: "alerted" });
    sendInspectionAlert("expired", id);

    Alert.alert(
      "Emergency contact notified",
      "Your timer ran out. We've texted your emergency contact to check on you. Tap \"I'm safe\" once you are okay.",
      [
        { text: "Add 10 minutes", onPress: handleExtend },
        {
          text: "I'm safe — check out",
          style: "cancel",
          onPress: () => checkOut(),
        },
      ],
    );
  }

  const timer = useSessionTimer(endsAt, handleExpire, handleWarning);

  // --- Actions -------------------------------------------------------------

  async function handleExtend() {
    setAlertStage("none");
    setEndsAt((prev) => Math.max(prev ?? Date.now(), Date.now()) + 10 * 60_000);

    const row = sessionRef.current;
    if (row) {
      const updated = await extendSession(row, 10);
      if (updated) setActiveSession(updated);
      await createAlert(row.id, "extended_10");
    }
  }

  async function checkOut() {
    checkedOutRef.current = true;
    setEndsAt(null);

    const id = sessionRef.current?.id;
    if (id) await endSession(id);
    await AsyncStorage.removeItem(ACTIVE_SESSION_KEY);
    router.back();
  }

  function handleCheckOutPress() {
    if (alertStage !== "none") {
      checkOut();
      return;
    }
    Alert.alert("Check out", "End this inspection? Your timer will stop.", [
      { text: "Not yet", style: "cancel" },
      { text: "Check out", onPress: () => checkOut() },
    ]);
  }

  // --- UI ----------------------------------------------------------------

  if (loading) {
    return (
      <View style={[styles.container, styles.centre]}>
        <ActivityIndicator color="#2b9efc" />
        <Text style={styles.loadingText}>Loading inspection...</Text>
      </View>
    );
  }

  const isAlerting = alertStage !== "none";
  const showWarningStyle = timer.warningActive || isAlerting;

  let timerSub: string;
  if (alertStage === "expired") {
    timerSub =
      "🚨 Emergency contact notified — tap “I'm safe” when you are okay";
  } else if (timer.warningActive) {
    timerSub = "⚠️ Time is almost up — add time or check out";
  } else {
    timerSub = "We'll text you 5 minutes before your timer ends";
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerLabel}>Active Inspection</Text>
        <Text style={styles.address}>
          {session?.address || "123 Example Street"}
        </Text>
      </View>

      <View
        style={[styles.timerCard, showWarningStyle && styles.timerCardWarning]}
      >
        <Text style={styles.timerLabel}>Time Remaining</Text>
        <Text
          style={[
            styles.timerDisplay,
            showWarningStyle && styles.timerDisplayWarning,
          ]}
        >
          {timer.display}
        </Text>
        <Text style={styles.timerSub}>{timerSub}</Text>
      </View>

      <TouchableOpacity style={styles.extendButton} onPress={handleExtend}>
        <Text style={styles.extendButtonText}>＋ Add 10 Minutes</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.checkoutButton}
        onPress={handleCheckOutPress}
      >
        <Text style={styles.checkoutButtonText}>
          {isAlerting ? "✓ I'm Safe — Check Out" : "✓ Check Out Safely"}
        </Text>
      </TouchableOpacity>

      <Text style={styles.footnote}>
        You can leave this screen — the timer keeps running and you can re-open
        it from the Active tab.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    padding: 24,
    paddingTop: 40,
  },
  centre: {
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    color: "#3d3d3d",
  },
  header: {
    marginBottom: 32,
  },
  headerLabel: {
    fontSize: 12,
    color: "#3d3d3d",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 6,
  },
  address: {
    fontSize: 22,
    fontWeight: "600",
    color: "#3d3d3d",
    lineHeight: 28,
  },
  timerCard: {
    backgroundColor: "#f7f7f7",
    borderRadius: 16,
    padding: 32,
    alignItems: "center",
    marginBottom: 24,
    borderWidth: 2,
    borderColor: "transparent",
  },
  timerCardWarning: {
    backgroundColor: "#c5e0f6",
    borderColor: "#2b9efc",
  },
  timerLabel: {
    fontSize: 12,
    color: "#3d3d3d",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 12,
  },
  timerDisplay: {
    fontSize: 72,
    fontWeight: "200",
    color: "#3d3d3d",
    letterSpacing: 4,
    fontVariant: ["tabular-nums"],
  },
  timerDisplayWarning: {
    color: "#3d3d3d",
  },
  timerSub: {
    fontSize: 12,
    color: "#3d3d3d",
    marginTop: 8,
    textAlign: "center",
  },
  extendButton: {
    backgroundColor: "#c5e0f6",
    borderRadius: 12,
    padding: 18,
    alignItems: "center",
    marginBottom: 12,
  },
  extendButtonText: {
    color: "#3d3d3d",
    fontSize: 16,
    fontWeight: "600",
  },
  checkoutButton: {
    backgroundColor: "#2b9efc",
    borderRadius: 12,
    padding: 18,
    alignItems: "center",
    marginBottom: 16,
  },
  checkoutButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },
  footnote: {
    fontSize: 12,
    color: "#3d3d3d",
    textAlign: "center",
    lineHeight: 17,
  },
});
