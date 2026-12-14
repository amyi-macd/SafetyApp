import {
  Card,
  CardHeader,
  Field,
  Icon,
  kitStyles,
  PrimaryButton,
} from "@/components/ui/kit";
import { cardShadow, colours } from "@/constants/colours";
import {
  getTodaysInspections,
  InspectionEvent,
  requestCalendarPermission,
} from "@/lib/calendar";
import { checkSessionProfile } from "@/lib/profile";
import { hideInspectionTimer } from "@/lib/liveActivity";
import { endSession, getActiveSession, SessionRow } from "@/lib/sessions";
import { Image } from "expo-image";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Time limit choices shown as buttons on the Home screen.
const TIME_OPTIONS = [10, 15, 30, 45, 60];

export default function HomeScreen() {
  const router = useRouter();
  const [inspections, setInspections] = useState<InspectionEvent[]>([]);
  const [manualAddress, setManualAddress] = useState("");
  const [minutes, setMinutes] = useState(30);
  const addressInputRef = useRef<TextInput>(null);
  const insets = useSafeAreaInsets();
  const [isLoading, setIsLoading] = useState(true);
  const [hasPermission, setHasPermission] = useState(false);
  const [activeSession, setActiveSession] = useState<SessionRow | null>(null);

  useFocusEffect(
    useCallback(() => {
      getActiveSession().then((session) => {
        setActiveSession(session);
        // Clear a leftover Lock Screen timer if nothing is running any more.
        if (!session) hideInspectionTimer();
      });
    }, [])
  );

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
  async function startInspection(address: string, timerMinutes: number) {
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
        params: { address, durationMinutes: String(timerMinutes) },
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
    startInspection(inspection.address, minutes);
  };

  const handleStartManual = () => {
    if (!manualAddress.trim()) {
      Alert.alert("Address Required", "Please enter the property address.");
      return;
    }
    startInspection(manualAddress.trim(), minutes);
  };

  function formatTime(date: Date) {
    return date.toLocaleTimeString("en-AU", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: "Australia/Melbourne",
    });
  }

  function confirmEndActive() {
    if (!activeSession) return;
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
    );
  }

  function renderCalendar() {
    if (isLoading) {
      return (
        <View style={kitStyles.emptyBox}>
          <ActivityIndicator color={colours.primary} />
        </View>
      );
    }
    if (!hasPermission) {
      return (
        <TouchableOpacity style={kitStyles.emptyBox} onPress={loadInspections}>
          <Text style={[kitStyles.emptyText, { color: colours.primary }]}>
            Allow Calendar Access
          </Text>
        </TouchableOpacity>
      );
    }
    if (inspections.length === 0) {
      return (
        <View style={kitStyles.emptyBox}>
          <Text style={kitStyles.emptyText}>No inspections scheduled</Text>
        </View>
      );
    }
    return (
      <View style={{ gap: 8 }}>
        {inspections.map((item) => (
          <TouchableOpacity
            key={item.id}
            style={styles.eventRow}
            onPress={() => handleStartFromCalendar(item)}
            activeOpacity={0.7}
          >
            <View style={styles.eventTime}>
              <Text style={styles.eventTimeText}>
                {formatTime(item.startTime)}
              </Text>
              <Text style={styles.eventEndText}>
                {formatTime(item.endTime)}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.eventTitle} numberOfLines={1}>
                {item.title}
              </Text>
              <Text style={styles.eventAddress} numberOfLines={1}>
                {item.address || "No address"}
              </Text>
            </View>
            <View style={styles.eventStart}>
              <Icon name="play.fill" size={14} color={colours.white} />
            </View>
          </TouchableOpacity>
        ))}
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <ScrollView
        style={kitStyles.screen}
        contentContainerStyle={{ paddingBottom: insets.bottom + 96 }}
        contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.hero, { paddingTop: insets.top + 8 }]}>
          <Image
            source={require("@/assets/images/logo-white.png")}
            style={styles.logo}
          />
          <Text style={styles.appName}>Inspection Safety</Text>
          <Text style={styles.tagline}>Your safety comes first.</Text>
        </View>

        <View style={styles.body}>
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
                <Icon name="timer" size={28} color={colours.white} />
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
                onPress={confirmEndActive}
              >
                <Text style={styles.activeBannerEndText}>
                  I'm safe — end inspection
                </Text>
              </TouchableOpacity>
            </View>
          )}

          <Card>
            <CardHeader
              icon="clock"
              title="How long are you aiming to be here for?"
            />
            <Text style={styles.minutesText}>{minutes} minutes</Text>
            <View style={styles.chips}>
              {TIME_OPTIONS.map((option) => {
                const selected = option === minutes;
                return (
                  <TouchableOpacity
                    key={option}
                    style={[styles.chip, selected && styles.chipSelected]}
                    onPress={() => setMinutes(option)}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        selected && styles.chipTextSelected,
                      ]}
                    >
                      {option}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </Card>

          <Card>
            <CardHeader
              icon="calendar"
              title="Today's Inspections"
              subtitle="View your scheduled inspections and appraisals."
              chevron
              onPress={loadInspections}
            />
            {renderCalendar()}
          </Card>

          <Card>
            <CardHeader
              icon="mappin.circle.fill"
              title="Property Address"
              subtitle="Enter an address manually."
              chevron
              onPress={() => addressInputRef.current?.focus()}
            />
            <Field
              inputRef={addressInputRef}
              placeholder="Enter property address..."
              value={manualAddress}
              onChangeText={setManualAddress}
              autoCapitalize="words"
              returnKeyType="done"
            />
          </Card>

          <PrimaryButton
            label="Start Inspection"
            trailingIcon="chevron.right"
            onPress={handleStartManual}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: colours.primary,
    alignItems: "center",
    paddingBottom: 48,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
  },
  logo: {
    width: 96,
    height: 96,
    marginBottom: 8,
  },
  appName: {
    color: colours.white,
    fontSize: 30,
    fontWeight: "800",
  },
  tagline: {
    color: colours.white,
    fontSize: 17,
    marginTop: 4,
    opacity: 0.95,
  },
  body: {
    marginTop: -36,
    paddingHorizontal: 16,
    gap: 16,
  },
  minutesText: {
    fontSize: 32,
    fontWeight: "800",
    color: colours.primary,
    textAlign: "center",
  },
  chips: {
    flexDirection: "row",
    gap: 8,
  },
  chip: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: colours.chip,
    alignItems: "center",
    justifyContent: "center",
  },
  chipSelected: {
    backgroundColor: colours.primary,
  },
  chipText: {
    fontSize: 18,
    fontWeight: "700",
    color: colours.navy,
  },
  chipTextSelected: {
    color: colours.white,
  },
  eventRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colours.field,
    borderRadius: 12,
    padding: 12,
  },
  eventTime: {
    alignItems: "center",
    minWidth: 60,
  },
  eventTimeText: {
    fontSize: 14,
    fontWeight: "700",
    color: colours.navy,
  },
  eventEndText: {
    fontSize: 12,
    color: colours.muted,
    marginTop: 2,
  },
  eventTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: colours.navy,
  },
  eventAddress: {
    fontSize: 13,
    color: colours.muted,
    marginTop: 2,
  },
  eventStart: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colours.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  activeBanner: {
    backgroundColor: colours.navy,
    borderRadius: 18,
    padding: 16,
    ...cardShadow,
  },
  activeBannerMain: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  activeBannerTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: "#B8C7E6",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  activeBannerAddress: {
    fontSize: 16,
    fontWeight: "700",
    color: colours.white,
  },
  activeBannerAction: {
    fontSize: 15,
    fontWeight: "700",
    color: colours.white,
  },
  activeBannerEnd: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#FFFFFF40",
    alignItems: "center",
  },
  activeBannerEndText: {
    color: "#B8C7E6",
    fontSize: 14,
    fontWeight: "600",
  },
});
