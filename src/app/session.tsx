import {
  Icon,
  kitStyles,
  Notice,
  OutlineButton,
  PrimaryButton,
  ProgressRing,
} from "@/components/ui/kit";
import { colours } from "@/constants/colours";
import { useSessionTimer } from "@/hooks/use-session-timer";
import { sendInspectionAlert } from "@/lib/alerts";
import { showInspectionTimer } from "@/lib/liveActivity";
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
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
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
  const { width } = useWindowDimensions();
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

  // Mirror the countdown on the Lock Screen / Dynamic Island, and keep it in
  // step when time is added or the warning/expiry stage is reached.
  useEffect(() => {
    if (!session || checkedOutRef.current) return;
    showInspectionTimer(
      session,
      alertStage === "none" ? "active" : alertStage,
    );
  }, [session, alertStage]);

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
      <View style={[kitStyles.screen, styles.centre]}>
        <ActivityIndicator color={colours.primary} />
        <Text style={styles.loadingText}>Loading inspection...</Text>
      </View>
    );
  }

  const isExpired = alertStage === "expired";
  const isAlerting = alertStage !== "none";
  const isWarning = !isExpired && (timer.warningActive || alertStage === "warning");

  const ringColor = isExpired
    ? colours.danger
    : isWarning
      ? colours.warning
      : colours.primary;
  const totalSeconds = (session?.timer_minutes || 30) * 60;
  const ringSize = Math.min(270, width - 110);

  // "10 Fake St, Melbourne VIC 3000" -> street on the first line, suburb below.
  const [street, ...restOfAddress] = (session?.address || "No address").split(
    ",",
  );
  const suburb = restOfAddress.join(",").trim();

  return (
    <ScrollView
      style={kitStyles.screen}
      contentContainerStyle={styles.content}
    >
      <View style={styles.ringWrap}>
        <ProgressRing
          size={ringSize}
          thickness={14}
          progress={timer.secondsRemaining / totalSeconds}
          color={ringColor}
        >
          <Image
            source={require("@/assets/images/logo-blue.png")}
            style={styles.ringLogo}
          />
          <Text
            style={[styles.timerDisplay, isExpired && { color: colours.danger }]}
          >
            {timer.display}
          </Text>
          <Text style={styles.timerLabel}>TIME REMAINING</Text>
        </ProgressRing>
      </View>

      <View style={styles.addressCard}>
        <Icon name="mappin.circle.fill" size={34} />
        <View style={{ flex: 1 }}>
          <Text style={styles.street}>{street.trim()}</Text>
          {suburb ? <Text style={styles.suburb}>{suburb}</Text> : null}
        </View>
      </View>

      {isExpired ? (
        <Notice
          tone="danger"
          icon="exclamationmark.triangle.fill"
          title="Emergency contact notified"
          text={'Your timer ran out. Tap "I\'m Safe — Check Out" once you\'re okay.'}
        />
      ) : isWarning ? (
        <Notice
          tone="warning"
          icon="exclamationmark.triangle.fill"
          title="Less than 5 minutes remaining"
          text="Please complete your check out soon."
        />
      ) : (
        <Notice
          icon="info.circle"
          text="We'll text you 5 minutes before your timer ends."
        />
      )}

      <OutlineButton label="Add 10 Minutes" icon="plus" onPress={handleExtend} />

      <PrimaryButton
        label={isAlerting ? "I'm Safe — Check Out" : "Check Out Safely"}
        icon="checkmark"
        onPress={handleCheckOutPress}
      />

      <Text style={styles.footnote}>
        You can leave this screen — the timer keeps running and you can re-open
        it from the Active tab.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centre: {
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  loadingText: {
    fontSize: 15,
    color: colours.muted,
  },
  content: {
    padding: 20,
    gap: 16,
    paddingBottom: 40,
  },
  ringWrap: {
    alignItems: "center",
    paddingVertical: 8,
  },
  ringLogo: {
    width: 56,
    height: 56,
    marginBottom: 4,
  },
  timerDisplay: {
    fontSize: 64,
    fontWeight: "800",
    color: colours.navy,
    fontVariant: ["tabular-nums"],
  },
  timerLabel: {
    fontSize: 14,
    fontWeight: "700",
    color: colours.navy,
    letterSpacing: 2.5,
    marginTop: 2,
  },
  addressCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: colours.primarySoft,
    borderRadius: 16,
    padding: 16,
  },
  street: {
    fontSize: 19,
    fontWeight: "700",
    color: colours.navy,
  },
  suburb: {
    fontSize: 15,
    color: colours.text,
    marginTop: 2,
  },
  footnote: {
    fontSize: 13,
    color: colours.muted,
    textAlign: "center",
    lineHeight: 18,
  },
});
