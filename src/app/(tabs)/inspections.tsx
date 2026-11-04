import {
  endSession,
  getActiveSession,
  SessionRow,
  sessionEndsAt,
} from "@/lib/sessions";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

// Live MM:SS countdown to the given deadline.
function useCountdown(endsAt: number | null) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (endsAt == null) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [endsAt]);

  const remaining =
    endsAt == null ? 0 : Math.max(0, Math.round((endsAt - now) / 1000));
  const m = Math.floor(remaining / 60);
  const s = remaining % 60;
  return {
    remaining,
    label: `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`,
  };
}

function ActiveCard({
  session,
  onOpen,
  onEnd,
}: {
  session: SessionRow;
  onOpen: () => void;
  onEnd: () => void;
}) {
  const endsAt = sessionEndsAt(session);
  const { remaining, label } = useCountdown(endsAt);
  const overdue = remaining <= 0;
  const warning = remaining > 0 && remaining <= 5 * 60;

  return (
    <TouchableOpacity
      style={[
        styles.activeCard,
        (overdue || warning) && styles.activeCardWarning,
      ]}
      onPress={onOpen}
      activeOpacity={0.8}
    >
      <View style={styles.activeTop}>
        <View style={styles.livePill}>
          <View style={styles.liveDot} />
          <Text style={styles.livePillText}>
            {overdue ? "TIMER EXPIRED" : "IN PROGRESS"}
          </Text>
        </View>
      </View>

      <Text style={styles.activeAddress}>{session.address || "No address"}</Text>

      <Text
        style={[
          styles.activeTimer,
          (overdue || warning) && styles.activeTimerWarning,
        ]}
      >
        {overdue ? "00:00" : label}
      </Text>
      <Text style={styles.activeTimerLabel}>
        {overdue ? "Emergency contact notified" : "remaining"}
      </Text>

      <View style={styles.openButton}>
        <Text style={styles.openButtonText}>Open Inspection ›</Text>
      </View>

      <TouchableOpacity
        style={styles.endButton}
        onPress={onEnd}
        hitSlop={8}
      >
        <Text style={styles.endButtonText}>I'm safe — end inspection</Text>
      </TouchableOpacity>
    </TouchableOpacity>
  );
}

export default function ActiveInspectionScreen() {
  const router = useRouter();
  const [active, setActive] = useState<SessionRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const activeSession = await getActiveSession();
    setActive(activeSession);
    setLoading(false);
    setRefreshing(false);
  }, []);

  // Refresh every time the tab is focused.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const onRefresh = () => {
    setRefreshing(true);
    load();
  };

  const openActive = () => {
    if (!active) return;
    router.push({ pathname: "/session", params: { sessionId: active.id } });
  };

  const endActive = () => {
    if (!active) return;
    Alert.alert(
      "End inspection",
      `Only do this if you're safe. End the inspection at ${
        active.address || "this property"
      }?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "I'm safe — end it",
          style: "destructive",
          onPress: async () => {
            await endSession(active.id);
            load();
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={styles.centre}>
        <ActivityIndicator color="#2b9efc" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Active Inspection</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#2b9efc"
          />
        }
      >
        {active ? (
          <ActiveCard session={active} onOpen={openActive} onEnd={endActive} />
        ) : (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No inspection running</Text>
            <Text style={styles.emptySubtitle}>
              Start one from the Home tab. While it's running it'll show here
              so you can re-open it and check out.
            </Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  centre: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
  },
  header: {
    padding: 24,
    paddingTop: 60,
    paddingBottom: 12,
    borderBottomWidth: 0.5,
    borderBottomColor: "#c5e0f6",
  },
  title: {
    fontSize: 28,
    fontWeight: "600",
    color: "#3d3d3d",
  },
  list: {
    padding: 16,
    paddingBottom: 40,
  },
  activeCard: {
    backgroundColor: "#f7f7f7",
    borderRadius: 16,
    padding: 24,
    borderWidth: 2,
    borderColor: "#2b9efc",
    marginBottom: 8,
  },
  activeCardWarning: {
    backgroundColor: "#c5e0f6",
    borderColor: "#2b9efc",
  },
  activeTop: {
    flexDirection: "row",
    marginBottom: 12,
  },
  livePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#2b9efc1a",
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#2b9efc",
  },
  livePillText: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.5,
    color: "#3d3d3d",
  },
  activeAddress: {
    fontSize: 18,
    fontWeight: "600",
    color: "#3d3d3d",
    marginBottom: 16,
  },
  activeTimer: {
    fontSize: 56,
    fontWeight: "200",
    color: "#3d3d3d",
    letterSpacing: 3,
    fontVariant: ["tabular-nums"],
  },
  activeTimerWarning: {
    color: "#3d3d3d",
  },
  activeTimerLabel: {
    fontSize: 12,
    color: "#3d3d3d",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 20,
  },
  openButton: {
    backgroundColor: "#2b9efc",
    borderRadius: 12,
    padding: 16,
    alignItems: "center",
  },
  openButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },
  endButton: {
    marginTop: 12,
    alignItems: "center",
    paddingVertical: 4,
  },
  endButtonText: {
    color: "#3d3d3d",
    fontSize: 13,
    fontWeight: "600",
  },
  emptyCard: {
    backgroundColor: "#f7f7f7",
    borderRadius: 16,
    padding: 24,
    marginBottom: 8,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: "600",
    color: "#3d3d3d",
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    color: "#3d3d3d",
    lineHeight: 19,
  },
});
