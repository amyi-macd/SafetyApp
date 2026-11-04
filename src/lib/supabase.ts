import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

// The auth session is persisted with AsyncStorage (Supabase's recommended
// storage for Expo). expo-secure-store can reject values over ~2 KB on iOS,
// and a Supabase session is usually larger than that, which would silently
// sign the device out on every launch and orphan the agent's profile.
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

let signInPromise: Promise<string | null> | null = null;

// If the session is ever lost, sign in again on the next request.
supabase.auth.onAuthStateChange((event) => {
  if (event === "SIGNED_OUT") signInPromise = null;
});

/**
 * Make sure this device is signed in to Supabase Auth and return the user id.
 *
 * Every phone gets its own anonymous account the first time the app runs; the
 * database's Row-Level Security policies use that account to keep each agent's
 * profile, sessions and alerts private to them.
 */
export function ensureSignedIn(): Promise<string | null> {
  if (!signInPromise) {
    signInPromise = (async () => {
      const { data } = await supabase.auth.getSession();
      if (data.session?.user) return data.session.user.id;

      const { data: signedIn, error } = await supabase.auth.signInAnonymously();
      if (error || !signedIn.user) {
        console.error("Anonymous sign-in failed:", error?.message);
        return null;
      }
      return signedIn.user.id;
    })();

    // Don't cache a failure (e.g. offline) — retry on the next call.
    signInPromise.then((id) => {
      if (!id) signInPromise = null;
    });
  }
  return signInPromise;
}
