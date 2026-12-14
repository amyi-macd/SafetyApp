// Shared building blocks for the Inspection Safety screens: blue screen header,
// white cards, buttons, text fields, SF Symbol icons and the countdown ring.
//
// Everything here uses packages already inside the TestFlight build (no new
// native code), so design changes can ship as an over-the-air update.

import { cardShadow, colours } from "@/constants/colours";
import { SymbolView, type SFSymbol } from "expo-symbols";
import { ReactNode, Ref } from "react";
import {
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TouchableOpacity,
  View,
  ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export function Icon({
  name,
  size = 24,
  color = colours.primary,
}: {
  name: SFSymbol;
  size?: number;
  color?: string;
}) {
  return (
    <SymbolView
      name={name}
      size={size}
      tintColor={color}
      style={{ width: size, height: size }}
      fallback={<View style={{ width: size, height: size }} />}
    />
  );
}

// Extra space at the bottom of a tab screen's scroll view so the last item
// (e.g. Save Profile) can scroll clear of the floating tab bar.
export function useTabBarClearance() {
  const insets = useSafeAreaInsets();
  return insets.bottom + 100;
}

// Blue bar at the top of a tab screen, with the title centred in white.
export function ScreenHeader({ title }: { title: string }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
      <Text style={styles.headerTitle}>{title}</Text>
    </View>
  );
}

export function Card({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.card, style]}>{children}</View>;
}

// Icon + title (+ optional subtitle and chevron) at the top of a card.
export function CardHeader({
  icon,
  title,
  subtitle,
  chevron,
  onPress,
}: {
  icon: SFSymbol;
  title: string;
  subtitle?: string;
  chevron?: boolean;
  onPress?: () => void;
}) {
  const content = (
    <View style={styles.cardHeader}>
      <Icon name={icon} size={30} />
      <View style={{ flex: 1 }}>
        <Text style={styles.cardTitle}>{title}</Text>
        {subtitle ? <Text style={styles.cardSubtitle}>{subtitle}</Text> : null}
      </View>
      {chevron ? (
        <Icon name="chevron.right" size={16} color={colours.navy} />
      ) : null}
    </View>
  );
  return onPress ? (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7}>
      {content}
    </TouchableOpacity>
  ) : (
    content
  );
}

export function PrimaryButton({
  label,
  onPress,
  icon,
  trailingIcon,
  disabled,
  color = colours.primary,
  style,
}: {
  label: string;
  onPress: () => void;
  icon?: SFSymbol;
  trailingIcon?: SFSymbol;
  disabled?: boolean;
  color?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <TouchableOpacity
      style={[
        styles.button,
        { backgroundColor: color },
        disabled && { opacity: 0.6 },
        style,
      ]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.8}
    >
      {icon ? <Icon name={icon} size={20} color={colours.white} /> : null}
      <Text style={styles.buttonText}>{label}</Text>
      {trailingIcon ? (
        <Icon name={trailingIcon} size={16} color={colours.white} />
      ) : null}
    </TouchableOpacity>
  );
}

export function OutlineButton({
  label,
  onPress,
  icon,
  style,
}: {
  label: string;
  onPress: () => void;
  icon?: SFSymbol;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <TouchableOpacity
      style={[styles.button, styles.outlineButton, style]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      {icon ? <Icon name={icon} size={20} /> : null}
      <Text style={[styles.buttonText, { color: colours.primary }]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

// Labelled text input.
export function Field({
  label,
  inputRef,
  ...inputProps
}: { label?: string; inputRef?: Ref<TextInput> } & TextInputProps) {
  return (
    <View style={styles.field}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <TextInput
        ref={inputRef}
        placeholderTextColor={colours.muted}
        {...inputProps}
        style={[styles.input, inputProps.style]}
      />
    </View>
  );
}

// Coloured box with an icon and one or two lines of text: info, warning or
// danger notices.
export function Notice({
  icon,
  title,
  text,
  tone = "info",
}: {
  icon: SFSymbol;
  title?: string;
  text: string;
  tone?: "info" | "warning" | "danger";
}) {
  const palette = {
    info: { bg: colours.primarySoft, fg: colours.primary },
    warning: { bg: colours.warningSoft, fg: colours.warning },
    danger: { bg: colours.dangerSoft, fg: colours.danger },
  }[tone];
  return (
    <View style={[styles.notice, { backgroundColor: palette.bg }]}>
      <Icon name={icon} size={28} color={palette.fg} />
      <View style={{ flex: 1 }}>
        {title ? (
          <Text style={[styles.noticeTitle, { color: palette.fg }]}>
            {title}
          </Text>
        ) : null}
        <Text style={styles.noticeText}>{text}</Text>
      </View>
    </View>
  );
}

/**
 * Circular countdown ring drawn with plain Views (no SVG library needed).
 * `progress` is the fraction of time remaining, 0–1, drawn clockwise from the
 * top. Each half of the circle is a half-arc clipped to its side and rotated
 * into place.
 */
export function ProgressRing({
  size,
  thickness,
  progress,
  color,
  trackColor = colours.ringTrack,
  children,
}: {
  size: number;
  thickness: number;
  progress: number;
  color: string;
  trackColor?: string;
  children?: ReactNode;
}) {
  const p = Math.min(1, Math.max(0, progress));
  const half = size / 2;
  // A circle with two adjacent borders coloured shows a half-arc; rotated 45°
  // it covers exactly the right (top+right borders) or left (bottom+left) half.
  const rightRotation = 45 - 180 + Math.min(p, 0.5) * 360;
  const leftRotation = 45 - 180 + Math.max(p - 0.5, 0) * 360;
  const arc = {
    position: "absolute" as const,
    width: size,
    height: size,
    borderRadius: half,
    borderWidth: thickness,
    borderColor: "transparent",
  };

  return (
    <View style={{ width: size, height: size }}>
      <View
        style={[arc, { borderColor: trackColor }]}
      />
      {/* Right half: first 50% of the remaining time */}
      <View
        style={{
          position: "absolute",
          left: half,
          width: half,
          height: size,
          overflow: "hidden",
        }}
      >
        <View
          style={[
            arc,
            {
              left: -half,
              borderTopColor: color,
              borderRightColor: color,
              transform: [{ rotate: `${rightRotation}deg` }],
            },
          ]}
        />
      </View>
      {/* Left half: the rest */}
      <View
        style={{
          position: "absolute",
          left: 0,
          width: half,
          height: size,
          overflow: "hidden",
        }}
      >
        <View
          style={[
            arc,
            {
              borderBottomColor: color,
              borderLeftColor: color,
              transform: [{ rotate: `${leftRotation}deg` }],
            },
          ]}
        />
      </View>
      <View style={[StyleSheet.absoluteFill, styles.ringCentre]}>
        {children}
      </View>
    </View>
  );
}

export const kitStyles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colours.screen,
  },
  content: {
    padding: 16,
    gap: 16,
    paddingBottom: 40,
  },
  emptyBox: {
    backgroundColor: colours.chip,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: "center",
  },
  emptyText: {
    fontSize: 15,
    fontWeight: "600",
    color: colours.navy,
    textAlign: "center",
  },
});

const styles = StyleSheet.create({
  header: {
    backgroundColor: colours.primary,
    paddingBottom: 18,
    alignItems: "center",
  },
  headerTitle: {
    color: colours.white,
    fontSize: 22,
    fontWeight: "700",
  },
  card: {
    backgroundColor: colours.card,
    borderRadius: 18,
    padding: 16,
    gap: 14,
    ...cardShadow,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  cardTitle: {
    fontSize: 19,
    fontWeight: "700",
    color: colours.navy,
  },
  cardSubtitle: {
    fontSize: 14,
    color: colours.muted,
    marginTop: 2,
    lineHeight: 19,
  },
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    borderRadius: 14,
    paddingVertical: 17,
    paddingHorizontal: 20,
  },
  outlineButton: {
    backgroundColor: colours.white,
    borderWidth: 1.5,
    borderColor: colours.primary,
  },
  buttonText: {
    color: colours.white,
    fontSize: 18,
    fontWeight: "700",
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 15,
    fontWeight: "600",
    color: colours.navy,
  },
  input: {
    backgroundColor: colours.field,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colours.border,
    paddingVertical: 14,
    paddingHorizontal: 16,
    fontSize: 16,
    color: colours.navy,
  },
  notice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderRadius: 14,
    padding: 14,
  },
  noticeTitle: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 2,
  },
  noticeText: {
    fontSize: 14,
    color: colours.text,
    lineHeight: 19,
  },
  ringCentre: {
    alignItems: "center",
    justifyContent: "center",
  },
});
