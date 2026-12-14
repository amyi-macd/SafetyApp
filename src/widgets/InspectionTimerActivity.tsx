// Lock Screen / Dynamic Island Live Activity showing the inspection countdown.
//
// The layout function below (marked with the 'widget' directive) is turned into
// a string at build time and runs inside the iOS widget extension, not in the
// app. Rules there: only @expo/ui/swift-ui components and modifiers, no hooks,
// no async, and no values from outside the function (constants live inside).
//
// The countdown uses SwiftUI's built-in timer text, so iOS keeps it ticking on
// the Lock Screen even when the app is closed or suspended.
//
// Import this module only through src/lib/liveActivity.ts, which loads it
// lazily: it needs native code that Expo Go and older builds don't have.

import {
  HStack,
  Image,
  ProgressView,
  Spacer,
  Text,
  VStack,
} from "@expo/ui/swift-ui";
import {
  font,
  foregroundStyle,
  frame,
  monospacedDigit,
  padding,
  tint,
} from "@expo/ui/swift-ui/modifiers";
import { createLiveActivity, type LiveActivityEnvironment } from "expo-widgets";

export type InspectionTimerProps = {
  street: string; // first line of the address, e.g. "10 Fake St"
  startedAt: number; // ms since epoch
  endsAt: number; // ms since epoch
  status: "active" | "warning" | "expired";
};

function InspectionTimer(
  props: InspectionTimerProps,
  environment: LiveActivityEnvironment,
) {
  "widget";

  const BLUE = "#1A7FF0";
  const ORANGE = "#F26A10";
  const RED = "#D92D20";
  const MUTED = "#8A93A6";

  const colour =
    props.status === "expired"
      ? RED
      : props.status === "warning"
        ? ORANGE
        : BLUE;
  const heading =
    props.status === "expired"
      ? "TIME'S UP — CHECK OUT NOW"
      : props.status === "warning"
        ? "LESS THAN 5 MINUTES LEFT"
        : "INSPECTION IN PROGRESS";
  const range = { lower: new Date(props.startedAt), upper: new Date(props.endsAt) };

  const countdown = (size: number, width: number) => (
    <Text
      timerInterval={range}
      countsDown
      modifiers={[
        font({ size, weight: "bold", design: "rounded" }),
        monospacedDigit(),
        foregroundStyle(colour),
        frame({ width, alignment: "trailing" }),
      ]}
    />
  );

  const progress = (
    <ProgressView
      timerInterval={range}
      countsDown
      modifiers={[tint(colour)]}
    />
  );

  return {
    // Lock Screen and notification banner.
    banner: (
      <VStack alignment="leading" spacing={10} modifiers={[padding({ all: 16 })]}>
        <HStack spacing={12}>
          <Image systemName="house.fill" size={24} color={colour} />
          <VStack alignment="leading" spacing={2}>
            <Text
              modifiers={[
                font({ size: 12, weight: "bold" }),
                foregroundStyle(colour),
              ]}
            >
              {heading}
            </Text>
            <Text modifiers={[font({ size: 17, weight: "semibold" })]}>
              {props.street}
            </Text>
          </VStack>
          <Spacer />
          {countdown(32, 104)}
        </HStack>
        {progress}
        <Text modifiers={[font({ size: 13 }), foregroundStyle(MUTED)]}>
          Remember to check out in Inspection Safety when you leave.
        </Text>
      </VStack>
    ),

    // Dynamic Island (iPhone 14 Pro and later).
    compactLeading: <Image systemName="house.fill" size={16} color={colour} />,
    compactTrailing: countdown(15, 52),
    minimal: <Image systemName="timer" size={16} color={colour} />,
    expandedLeading: (
      <VStack alignment="leading" spacing={2} modifiers={[padding({ leading: 6 })]}>
        <Text modifiers={[font({ size: 11, weight: "bold" }), foregroundStyle(colour)]}>
          {heading}
        </Text>
        <Text modifiers={[font({ size: 15, weight: "semibold" })]}>
          {props.street}
        </Text>
      </VStack>
    ),
    expandedTrailing: countdown(28, 96),
    expandedBottom: (
      <VStack spacing={6} modifiers={[padding({ horizontal: 6 })]}>
        {progress}
        <Text modifiers={[font({ size: 12 }), foregroundStyle(MUTED)]}>
          Remember to check out when you leave.
        </Text>
      </VStack>
    ),
  };
}

export default createLiveActivity("InspectionTimer", InspectionTimer);
