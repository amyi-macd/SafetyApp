import {
  Card,
  Icon,
  kitStyles,
  PrimaryButton,
  ScreenHeader,
  useTabBarClearance,
} from "@/components/ui/kit";
import { colours } from "@/constants/colours";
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

  const tone = overdue
    ? colours.danger
    : warning
      ? colours.warning
      : colours.primary;

  return (
    <Card>
      <View style={[styles.pill, { backgroundColor: tone + "1A" }]}>
        <View style={[styles.pillDot, { backgroundColor: tone }]} />
        <Text style={[styles.pillText, { color: tone }]}>
          {overdue
            ? "TIMER EXPIRED"
            : warning
              ? "LESS THAN 5 MINUTES"
              : "IN PROGRESS"}
        </Text>
      </View>

      <View style={styles.addressRow}>
        <Icon name="mappin.circle.fill" size={30} />
        <Text style={styles.address}>{session.address || "No address"}</Text>
      </View>

      <View style={styles.timerBlock}>
        <Text style={[styles.timer, { color: overdue ? colours.danger : colours.navy }]}>
          {overdue ? "00:00" : label}
        </Text>
        <Text style={styles.timerLabel}>
          {overdue ? "EMERGENCY CONTACT NOTIFIED" : "TIME REMAINING"}
        </Text>
      </View>

      <PrimaryButton
        label="Open Inspection"
        trailingIcon="chevron.right"
        onPress={onOpen}
      />

      <TouchableOpacity style={styles.endButton} onPress={onEnd} hitSlop={8}>
        <Text style={styles.endButtonText}>I'm safe — end inspection</Text>
      </TouchableOpacity>
    </Card>
  );
}

export default function ActiveInspectionScreen() {
  const router = useRouter();
  const [active, setActive] = useState<SessionRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const tabBarClearance = useTabBarClearance();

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
      <View style={[kitStyles.screen, styles.centre]}>
        <ActivityIndicator color={colours.primary} />
      </View>
    );
  }

  return (
    <View style={kitStyles.screen}>
      <ScreenHeader title="Active Inspection" />

      <ScrollView
        contentContainerStyle={[
          kitStyles.content,
          { paddingBottom: tabBarClearance },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colours.primary}
          />
        }
      >
        {active ? (
          <ActiveCard session={active} onOpen={openActive} onEnd={endActive} />
        ) : (
          <Card style={styles.emptyCard}>
            <Icon name="timer" size={44} />
            <Text style={styles.emptyTitle}>No inspection running</Text>
            <Text style={styles.emptySubtitle}>
              Start one from the Home tab. While it's running it'll show here
              so you can re-open it and check out.
            </Text>
          </Card>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  centre: {
    alignItems: "center",
    justifyContent: "center",
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  pillDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  pillText: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  addressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  address: {
    flex: 1,
    fontSize: 18,
    fontWeight: "700",
    color: colours.navy,
  },
  timerBlock: {
    alignItems: "center",
    paddingVertical: 4,
  },
  timer: {
    fontSize: 60,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  timerLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: colours.navy,
    letterSpacing: 2,
  },
  endButton: {
    alignItems: "center",
    paddingVertical: 2,
  },
  endButtonText: {
    color: colours.muted,
    fontSize: 15,
    fontWeight: "600",
  },
  emptyCard: {
    alignItems: "center",
    paddingVertical: 28,
  },
  emptyTitle: {
    fontSize: 19,
    fontWeight: "700",
    color: colours.navy,
  },
  emptySubtitle: {
    fontSize: 15,
    color: colours.muted,
    lineHeight: 21,
    textAlign: "center",
  },
});
