import { AnimatedSplashOverlay } from "@/components/animated-icon";
import { colours } from "@/constants/colours";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useColorScheme } from "react-native";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();

  return (
    <ThemeProvider value={colorScheme === "dark" ? DarkTheme : DefaultTheme}>
      {/* Every screen has a blue header, so use white status-bar text. */}
      <StatusBar style="light" />
      <AnimatedSplashOverlay />
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="session"
          options={{
            headerShown: true,
            title: "Active Inspection",
            headerBackButtonDisplayMode: "minimal",
            headerStyle: { backgroundColor: colours.primary },
            headerTintColor: colours.white,
            headerTitleStyle: { fontSize: 20, fontWeight: "700" },
            headerShadowVisible: false,
          }}
        />
      </Stack>
    </ThemeProvider>
  );
}
