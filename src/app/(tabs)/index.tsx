import {
  getTodaysInspections,
  InspectionEvent,
  requestCalendarPermission,
} from "@/lib/calendar";
import { checkSessionProfile } from "@/lib/profile";
import { endSession, getActiveSession, SessionRow } from "@/lib/sessions";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

export default function HomeScreen() {
  const router = useRouter();
  const [inspections, setInspections] = useState<InspectionEvent[]>([]);
  const [manualAddress, setManualAddress] = useState("");
  const [durationInput, setDurationInput] = useState("30");
  const [isLoading, setIsLoading] = useState(true);
  const [hasPermission, setHasPermission] = useState(false);
  const [activeSession, setActiveSession] = useState<SessionRow | null>(null);

  useFocusEffect(
    useCallback(() => {
      getActiveSession().then(setActiveSession);
    }, [])
  );

  const MIN_MINUTES = 10;
  const MAX_MINUTES = 240;

  // Returns the validated time limit in minutes, or null (after alerting) if invalid.
  function resolveDuration(): number | null {
    const minutes = parseInt(durationInput, 10);
    if (!minutes || minutes < MIN_MINUTES || minutes > MAX_MINUTES) {
      Alert.alert(
        "Check the time limit",
        `Enter a time limit between ${MIN_MINUTES} and ${MAX_MINUTES} minutes.`
      );
      return null;
    }
    return minutes;
  }

  useEffect(() => {
    loadInspections();
  }, []);

  async function loadInspections() {
    setIsLoading(true);
    const granted = await requestCalendarPermission();
    setHasPermission(granted);

    if (granted) {
      const events = await getTodaysInspections();
      setInspections(events);
    }
    setIsLoading(false);
  }

  // Start a new inspection, first checking the profile is complete and there
  // isn't one already running.
  async function startInspection(address: string, minutes: number) {
    const check = await checkSessionProfile();
    if (!check.ok) {
      Alert.alert("Complete your profile first", check.reason, [
        { text: "Not now", style: "cancel" },
        {
          text: "Go to Profile",
          onPress: () => router.push("/profile"),
        },
      ]);
      return;
    }

    const go = () =>
      router.push({
        pathname: "/session",
        params: { address, durationMinutes: String(minutes) },
      });

    if (!activeSession) {
      go();
      return;
    }

    Alert.alert(
      "Inspection in progress",
      `You're still checked in at ${
        activeSession.address || "another property"
      }. End it before starting a new one?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Resume it",
          onPress: () =>
            router.push({
              pathname: "/session",
              params: { sessionId: activeSession.id },
            }),
        },
        {
          text: "End & start new",
          style: "destructive",
          onPress: async () => {
            await endSession(activeSession.id);
            setActiveSession(null);
            go();
          },
        },
      ]
    );
  }

  const handleStartFromCalendar = (inspection: InspectionEvent) => {
    if (!inspection.address) {
      Alert.alert(
        "No Address",
        "This inspection has no address in the calendar. Please enter it manually."
      );
      return;
    }
    const minutes = resolveDuration();
    if (minutes === null) return;
    startInspection(inspection.address, minutes);
  };

  const handleStartManual = () => {
    if (!manualAddress.trim()) {
      Alert.alert("Address Required", "Please enter the property address.");
      return;
    }
    const minutes = resolveDuration();
    if (minutes === null) return;
    startInspection(manualAddress, minutes);
  };

  function formatTime(date: Date) {
    return date.toLocaleTimeString("en-AU", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      timeZone: "Australia/Melbourne",
    });
  }

  const renderInspection = ({ item }: { item: InspectionEvent }) => (
    <TouchableOpacity
      style={styles.inspectionCard}
      onPress={() => handleStartFromCalendar(item)}
    >
      <View style={styles.inspectionTime}>
        <Text style={styles.timeText}>{formatTime(item.startTime)}</Text>
        <Text style={styles.durationText}>{formatTime(item.endTime)}</Text>
      </View>
      <View style={styles.inspectionInfo}>
        <Text style={styles.inspectionTitle} numberOfLines={1}>
          {item.title}
        </Text>
        <Text style={styles.inspectionAddress} numberOfLines={1}>
          {item.address || "No address"}
        </Text>
        {item.phone && <Text style={styles.inspectionPhone}>{item.phone}</Text>}
      </View>
      <View style={styles.startArrow}>
        <Text style={styles.startArrowText}>▶</Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.logo}>
          Inspection <Text style={styles.logoBold}>Safety</Text>
        </Text>
      </View>

      <View style={styles.container}>
      {activeSession && (
        <View style={styles.activeBanner}>
          <TouchableOpacity
            style={styles.activeBannerMain}
            onPress={() =>
              router.push({
                pathname: "/session",
                params: { sessionId: activeSession.id },
              })
            }
          >
            <View style={styles.activeBannerDot} />
            <View style={{ flex: 1 }}>
              <Text style={styles.activeBannerTitle}>
                Inspection in progress
              </Text>
              <Text style={styles.activeBannerAddress} numberOfLines={1}>
                {activeSession.address || "No address"}
              </Text>
            </View>
            <Text style={styles.activeBannerAction}>Resume ›</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.activeBannerEnd}
            onPress={() =>
              Alert.alert(
                "End inspection",
                `Only do this if you're safe. End the inspection at ${
                  activeSession.address || "this property"
                }?`,
                [
                  { text: "Cancel", style: "cancel" },
                  {
                    text: "I'm safe — end it",
                    style: "destructive",
                    onPress: async () => {
                      await endSession(activeSession.id);
                      setActiveSession(null);
                    },
                  },
                ]
              )
            }
          >
            <Text style={styles.activeBannerEndText}>I'm safe — end inspection</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Today's inspections from calendar */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>TODAY'S INSPECTIONS</Text>

        {isLoading ? (
          <Text style={styles.loadingText}>Loading calendar...</Text>
        ) : !hasPermission ? (
          <TouchableOpacity
            style={styles.permissionButton}
            onPress={loadInspections}
          >
            <Text style={styles.permissionButtonText}>
              Allow Calendar Access
            </Text>
          </TouchableOpacity>
        ) : inspections.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>
              No inspections scheduled for today
            </Text>
          </View>
        ) : (
          <FlatList
            data={inspections}
            renderItem={renderInspection}
            keyExtractor={(item) => item.id}
            scrollEnabled={false}
            ItemSeparatorComponent={() => <View style={styles.separator} />}
          />
        )}
      </View>

      {/* Manual entry */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>MANUAL ENTRY</Text>
        <TextInput
          style={styles.input}
          placeholder="Enter address manually..."
          placeholderTextColor="#3d3d3d"
          value={manualAddress}
          onChangeText={setManualAddress}
          autoCapitalize="words"
        />

        <Text style={styles.fieldLabel}>TIME LIMIT</Text>
        <View style={styles.durationInputRow}>
          <TextInput
            style={styles.durationInput}
            value={durationInput}
            onChangeText={(text) =>
              setDurationInput(text.replace(/[^0-9]/g, "").slice(0, 3))
            }
            keyboardType="number-pad"
            placeholder="30"
            placeholderTextColor="#3d3d3d"
            returnKeyType="done"
          />
          <Text style={styles.durationUnit}>minutes</Text>
        </View>
        <Text style={styles.durationHint}>
          Between {MIN_MINUTES} and {MAX_MINUTES} minutes
        </Text>

        <TouchableOpacity
          style={styles.manualButton}
          onPress={handleStartManual}
        >
          <Text style={styles.manualButtonText}>Start Inspection</Text>
        </TouchableOpacity>
      </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    padding: 24,
  },
  header: {
    backgroundColor: "#2b9efc",
    paddingTop: 60,
    paddingBottom: 22,
    paddingHorizontal: 24,
  },
  logo: {
    fontSize: 24,
    fontWeight: "400",
    color: "#ffffff",
    letterSpacing: 0.5,
  },
  logoBold: {
    fontWeight: "700",
  },
  section: {
    marginBottom: 28,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: "600",
    color: "#3d3d3d",
    letterSpacing: 1.5,
    marginBottom: 12,
  },
  loadingText: {
    fontSize: 14,
    color: "#3d3d3d",
    textAlign: "center",
    padding: 20,
  },
  activeBanner: {
    backgroundColor: "#2b9efc",
    borderRadius: 12,
    padding: 16,
    marginBottom: 24,
  },
  activeBannerMain: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  activeBannerEnd: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#FFFFFF33",
    alignItems: "center",
  },
  activeBannerEndText: {
    color: "#c5e0f6",
    fontSize: 13,
    fontWeight: "600",
  },
  activeBannerDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: "#2b9efc",
  },
  activeBannerTitle: {
    fontSize: 12,
    color: "#c5e0f6",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  activeBannerAddress: {
    fontSize: 15,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  activeBannerAction: {
    fontSize: 14,
    fontWeight: "600",
    color: "#c5e0f6",
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "#3d3d3d",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 10,
  },
  durationInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  durationInput: {
    width: 96,
    backgroundColor: "#f7f7f7",
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    fontSize: 18,
    fontWeight: "600",
    color: "#3d3d3d",
    textAlign: "center",
    borderWidth: 1,
    borderColor: "#c5e0f6",
  },
  durationUnit: {
    fontSize: 15,
    color: "#3d3d3d",
  },
  durationHint: {
    fontSize: 12,
    color: "#3d3d3d",
    marginTop: 8,
  },
  permissionButton: {
    backgroundColor: "#c5e0f6",
    borderRadius: 12,
    padding: 16,
    alignItems: "center",
  },
  permissionButtonText: {
    color: "#3d3d3d",
    fontSize: 15,
    fontWeight: "500",
  },
  emptyCard: {
    backgroundColor: "#f7f7f7",
    borderRadius: 12,
    padding: 20,
    alignItems: "center",
  },
  emptyText: {
    fontSize: 14,
    color: "#3d3d3d",
  },
  inspectionCard: {
    backgroundColor: "#f7f7f7",
    borderRadius: 12,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  inspectionTime: {
    alignItems: "center",
    minWidth: 56,
  },
  timeText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#3d3d3d",
  },
  durationText: {
    fontSize: 11,
    color: "#3d3d3d",
    marginTop: 2,
  },
  inspectionInfo: {
    flex: 1,
  },
  inspectionTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#3d3d3d",
    marginBottom: 2,
  },
  inspectionAddress: {
    fontSize: 13,
    color: "#3d3d3d",
    marginBottom: 2,
  },
  inspectionPhone: {
    fontSize: 12,
    color: "#3d3d3d",
  },
  startArrow: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#2b9efc",
    alignItems: "center",
    justifyContent: "center",
  },
  startArrowText: {
    color: "#FFFFFF",
    fontSize: 12,
  },
  separator: {
    height: 8,
  },
  input: {
    backgroundColor: "#f7f7f7",
    borderRadius: 12,
    padding: 16,
    fontSize: 15,
    color: "#3d3d3d",
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#c5e0f6",
  },
  manualButton: {
    backgroundColor: "#2b9efc",
    borderRadius: 12,
    padding: 18,
    alignItems: "center",
    marginTop: 20,
  },
  manualButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },
});
