import { AgentProfile, getProfile, saveProfile } from "@/lib/profile";
import { useEffect, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

export default function ProfileScreen() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [emergencyName, setEmergencyName] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);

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
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>My Profile</Text>
          <Text style={styles.subtitle}>
            Your details are used to notify your emergency contact if your
            safety timer expires.
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>YOUR DETAILS</Text>

          <Text style={styles.label}>Full Name</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Amy Macdonald"
            placeholderTextColor="#3d3d3d"
            value={name}
            onChangeText={setName}
            autoCapitalize="words"
          />

          <Text style={styles.label}>Mobile Number</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. 0444 123 456"
            placeholderTextColor="#3d3d3d"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
          />
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>EMERGENCY CONTACT</Text>
          <Text style={styles.sectionSubtitle}>
            This person will be notified by SMS if your timer expires and you do
            not respond.
          </Text>

          <Text style={styles.label}>Contact Name</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Jane Smith"
            placeholderTextColor="#3d3d3d"
            value={emergencyName}
            onChangeText={setEmergencyName}
            autoCapitalize="words"
          />

          <Text style={styles.label}>Contact Mobile Number</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. 0400 000 000"
            placeholderTextColor="#3d3d3d"
            value={emergencyPhone}
            onChangeText={setEmergencyPhone}
            keyboardType="phone-pad"
          />
        </View>

        <View style={styles.warningCard}>
          <Text style={styles.warningTitle}>⚠️ Important</Text>
          <Text style={styles.warningText}>
            Make sure your emergency contact knows they may receive safety
            alerts from this app. They should be someone who can take immediate
            action if needed.
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.saveButton, isSaving && styles.saveButtonDisabled]}
          onPress={handleSave}
          disabled={isSaving}
        >
          <Text style={styles.saveButtonText}>
            {isSaving
              ? "Saving..."
              : isSaved
              ? "✓ Profile Saved"
              : "Save Profile"}
          </Text>
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    padding: 24,
    paddingTop: 60,
  },
  header: {
    marginBottom: 32,
  },
  title: {
    fontSize: 28,
    fontWeight: "600",
    color: "#3d3d3d",
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: "#3d3d3d",
    lineHeight: 20,
  },
  section: {
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: "600",
    color: "#3d3d3d",
    letterSpacing: 1.5,
    marginBottom: 6,
  },
  sectionSubtitle: {
    fontSize: 13,
    color: "#3d3d3d",
    marginBottom: 16,
    lineHeight: 18,
  },
  label: {
    fontSize: 13,
    fontWeight: "500",
    color: "#3d3d3d",
    marginBottom: 6,
    marginTop: 12,
  },
  input: {
    backgroundColor: "#f7f7f7",
    borderRadius: 10,
    padding: 14,
    fontSize: 15,
    color: "#3d3d3d",
    borderWidth: 1,
    borderColor: "#c5e0f6",
  },
  warningCard: {
    backgroundColor: "#c5e0f6",
    borderRadius: 12,
    padding: 16,
    marginBottom: 24,
    borderLeftWidth: 3,
    borderLeftColor: "#2b9efc",
  },
  warningTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#3d3d3d",
    marginBottom: 6,
  },
  warningText: {
    fontSize: 13,
    color: "#3d3d3d",
    lineHeight: 19,
  },
  saveButton: {
    backgroundColor: "#2b9efc",
    borderRadius: 12,
    padding: 18,
    alignItems: "center",
    marginBottom: 12,
  },
  saveButtonDisabled: {
    backgroundColor: "#2b9efc8f",
  },
  saveButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },
});
