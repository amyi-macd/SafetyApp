import { colours } from "@/constants/colours";
import { NativeTabs } from "expo-router/unstable-native-tabs";

// Bottom tab bar: white, with the selected tab in Inspection Safety blue.
// iOS uses SF Symbols; the PNGs are the fallback on other platforms.
export default function AppTabs() {
  return (
    <NativeTabs
      backgroundColor={colours.white}
      tintColor={colours.primary}
      iconColor={{ default: colours.muted, selected: colours.primary }}
      labelStyle={{
        default: { color: colours.muted },
        selected: { color: colours.primary },
      }}
      indicatorColor={colours.primarySoft}
    >
      {/* Home draws its own blue header behind the status bar. */}
      <NativeTabs.Trigger name="index" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf="house.fill"
          src={require("@/assets/images/tabIcons/home.png")}
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="inspections">
        <NativeTabs.Trigger.Label>Active</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf="calendar"
          src={require("@/assets/images/tabIcons/explore.png")}
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf="person.fill"
          src={require("@/assets/images/tabIcons/profile.png")}
        />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
