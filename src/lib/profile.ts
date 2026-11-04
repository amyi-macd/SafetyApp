import { ensureSignedIn, supabase } from './supabase';

export type AgentProfile = {
  id?: string;
  name: string;
  email?: string | null;
  phone: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
};

// The signed-in agent's own profile (RLS only ever returns their row).
export async function getProfile() {
  const userId = await ensureSignedIn();
  if (!userId) return null;

  const { data, error } = await supabase
    .from('agents')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    console.error('Error loading profile:', error.message);
    return null;
  }

  return data;
}

// Fields that must be filled in before an inspection can start: the agent's own
// name + mobile number, and the emergency contact's name + mobile number.
const SESSION_REQUIRED_FIELDS: (keyof AgentProfile)[] = [
  'name',
  'phone',
  'emergency_contact_name',
  'emergency_contact_phone',
];

export type ProfileCheck =
  | { ok: true; profile: AgentProfile }
  | { ok: false; reason: string };

// Check the stored profile has everything we need to run a session safely.
export async function checkSessionProfile(): Promise<ProfileCheck> {
  const profile = await getProfile();

  if (!profile) {
    return {
      ok: false,
      reason:
        'Set up your profile with your name and mobile number, plus an emergency contact, before starting an inspection.',
    };
  }

  const missing = SESSION_REQUIRED_FIELDS.filter(
    (field) => !String(profile[field] ?? '').trim()
  );

  if (missing.length > 0) {
    return {
      ok: false,
      reason:
        'Add your name and mobile number, plus your emergency contact’s name and mobile number, before starting an inspection.',
    };
  }

  return { ok: true, profile: profile as AgentProfile };
}

export async function saveProfile(profile: AgentProfile) {
  const userId = await ensureSignedIn();
  if (!userId) return null;

  const { data, error } = await supabase
    .from('agents')
    .upsert({ ...profile, user_id: userId }, { onConflict: 'user_id' })
    .select()
    .single();

  if (error) {
    console.error('Error saving profile:', JSON.stringify(error));
    return null;
  }

  return data;
}