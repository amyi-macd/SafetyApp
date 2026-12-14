import {
  Card,
  CardHeader,
  Field,
  kitStyles,
  Notice,
  PrimaryButton,
  ScreenHeader,
  useTabBarClearance,
} from "@/components/ui/kit";
import { AgentProfile, getProfile, saveProfile } from "@/lib/profile";
import { useEffect, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
} from "react-native";

export default function ProfileScreen() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [emergencyName, setEmergencyName] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const tabBarClearance = useTabBarClearance();

  // Load existing profile on screen open
  useEffect(() => {
    async function loadProfile() {
      const profile = await getProfile();
      if (profile) {
        setName(profile.name || "");
        setPhone(profile.phone || "");
        setEmergencyName(profile.emergency_contact_name || "");
        setEmergencyPhone(profile.emergency_contact_phone || "");
      }
    }
    loadProfile();
  }, []);

  const handleSave = async () => {
    // Validate fields
    if (!name.trim()) {
      Alert.alert("Required", "Please enter your name.");
      return;
    }
    if (!phone.trim()) {
      Alert.alert("Required", "Please enter your phone number.");
      return;
    }
    if (!emergencyName.trim()) {
      Alert.alert("Required", "Please enter an emergency contact name.");
      return;
    }
    if (!emergencyPhone.trim()) {
      Alert.alert(
        "Required",
        "Please enter an emergency contact phone number."
      );
      return;
    }

    setIsSaving(true);

    const profile: AgentProfile = {
      name,
      phone,
      emergency_contact_name: emergencyName,
      emergency_contact_phone: emergencyPhone,
    };

    const saved = await saveProfile(profile);

    setIsSaving(false);

    if (saved) {
      setIsSaved(true);
      Alert.alert(
        "✓ Profile Saved",
        "Your details and emergency contact have been saved successfully."
      );
    } else {
      Alert.alert("Error", "Could not save your profile. Please try again.");
    }
  };

  return (
    <View style={kitStyles.screen}>
      <ScreenHeader title="Profile" />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={[
            kitStyles.content,
            { paddingBottom: tabBarClearance },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <Card>
            <CardHeader icon="person.fill" title="Your Details" />
            <Field
              label="Full Name"
              placeholder="e.g. Jane Smith"
              value={name}
              onChangeText={setName}
              autoCapitalize="words"
            />
            <Field
              label="Mobile Number"
              placeholder="e.g. 0412 345 678"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
            />
          </Card>

          <Card>
            <CardHeader icon="phone.fill" title="Emergency Contact" />
            <Field
              label="Contact Name"
              placeholder="e.g. John Smith"
              value={emergencyName}
              onChangeText={setEmergencyName}
              autoCapitalize="words"
            />
            <Field
              label="Contact Mobile Number"
              placeholder="e.g. 0412 345 678"
              value={emergencyPhone}
              onChangeText={setEmergencyPhone}
              keyboardType="phone-pad"
            />
            <Notice
              icon="info.circle"
              text="This person will be notified if you don't check out when your timer ends. They also get a text when you start and finish an inspection."
            />
          </Card>

          <PrimaryButton
            label={
              isSaving ? "Saving..." : isSaved ? "✓ Profile Saved" : "Save Profile"
            }
            onPress={handleSave}
            disabled={isSaving}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
