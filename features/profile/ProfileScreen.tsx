import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { type ReactNode, useState } from "react";
import { Platform, StyleSheet, Switch, Text, View } from "react-native";

import IphoneAutomationSetupCard from "@/components/IphoneAutomationSetupCard";
import PrivacyDataSection from "@/components/PrivacyDataSection";
import SalaryDayPickerModal from "@/components/SalaryDayPickerModal";
import { useAuth } from "@/context/AuthContext";
import { useExpense } from "@/context/ExpenseContext";
import { useSalary } from "@/context/SalaryContext";
import { useTheme } from "@/context/ThemeContext";
import SalaryCheckIn from "@/features/home/SalaryCheckIn";
import { saveProfile, setProfileSyncMode } from "@/repositories/profileRepository";
import { useAmountVisibilityStore } from "@/store/useAmountVisibilityStore";
import { Button, Card, Field, HeroCard, type IconName, PressableScale, Reveal, Screen, SectionHeader, Sheet } from "@/ui";
import { formatMoney } from "@/utils/money";

type EditField = "name" | "businessName" | "salary";
const LABELS: Record<EditField, string> = { name: "Name", businessName: "Business name", salary: "Monthly salary" };

function SettingRow({ icon, label, value, onPress, right }: { icon: IconName; label: string; value?: string; onPress?: () => void; right?: ReactNode }) {
  const { theme } = useTheme();
  const content = (
    <>
      <Ionicons color={theme.primary} name={icon} size={21} />
      <View style={styles.flex}>
        <Text style={[styles.label, { color: theme.text }]}>{label}</Text>
        {value ? <Text style={[styles.value, { color: theme.subText }]}>{value}</Text> : null}
      </View>
      {right || (onPress ? <Ionicons color={theme.subText} name="chevron-forward" size={18} /> : null)}
    </>
  );

  return onPress ? <PressableScale onPress={onPress} scaleTo={0.98} style={styles.row}>{content}</PressableScale> : <View style={styles.row}>{content}</View>;
}

export default function ProfileScreen() {
  const router = useRouter();
  const { theme, dark, setDark } = useTheme();
  const { user, userData, logout } = useAuth();
  const { expenses } = useExpense();
  const { saveSalaryProfile } = useSalary();
  const hidden = useAmountVisibilityStore((state) => state.hidden);
  const [editing, setEditing] = useState<EditField | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [pickingDay, setPickingDay] = useState(false);
  const isSalary = userData?.type !== "self-employed";
  const syncEnabled = userData?.syncMode === "sync_enabled";
  const displayName = userData?.name || userData?.businessName || "Your account";

  const attempt = async (task: () => Promise<unknown>, message: string) => {
    if (!user || busy) return false;
    setBusy(true);
    setNotice("");
    try {
      await task();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      return true;
    } catch (cause) {
      console.log("Profile update error:", cause);
      setNotice(message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const edit = (field: EditField) => {
    setDraft(String(userData?.[field] || ""));
    setError("");
    setEditing(field);
  };

  const save = async () => {
    const value = draft.trim();
    if (!editing || !user) return;
    if (!value) return setError("This can't be empty.");
    if (editing === "salary" && !(Number(value) > 0)) return setError("Enter an amount greater than zero.");

    const saved = await attempt(
      () => (editing === "salary" ? saveSalaryProfile({ salary: Number(value), source: "profile-edit" }) : saveProfile(user.uid, { [editing]: value })),
      "",
    );
    if (saved) setEditing(null);
    else setError("Could not save. Please try again.");
  };

  return (
    <>
      <Screen title="Profile">
        <Reveal>
          <HeroCard>
            <View style={styles.identity}>
              <View style={[styles.avatar, { backgroundColor: theme.accent }]}>
                <Text allowFontScaling={false} style={[styles.initial, { color: theme.hero[0] }]}>{displayName.charAt(0).toUpperCase()}</Text>
              </View>
              <View style={styles.flex}>
                <Text numberOfLines={1} style={styles.name}>{displayName}</Text>
                <Text numberOfLines={1} style={styles.email}>{userData?.email}</Text>
                <Text style={styles.email}>{isSalary ? "Salary account" : "Business account"} · {expenses.length} transactions</Text>
              </View>
            </View>
          </HeroCard>
        </Reveal>

        {notice ? <Text accessibilityLiveRegion="polite" style={{ color: theme.danger, fontSize: 14 }}>{notice}</Text> : null}

        <Reveal index={1}>
          <SectionHeader title="Details" />
          <Card style={styles.group}>
            <SettingRow icon="person-outline" label="Name" onPress={() => edit("name")} value={userData?.name || "Not set"} />
            {isSalary ? (
              <>
                <SettingRow icon="wallet-outline" label="Monthly salary" onPress={() => edit("salary")} value={hidden ? "₹ ••••••" : formatMoney(Number(userData?.salary || 0))} />
                <SettingRow icon="calendar-outline" label="Salary day" onPress={() => setPickingDay(true)} value={`Day ${userData?.salaryDate || 1} of the month`} />
              </>
            ) : (
              <>
                <SettingRow icon="briefcase-outline" label="Business name" onPress={() => edit("businessName")} value={userData?.businessName || "Not set"} />
                <SettingRow icon="people-outline" label="Clients and money owed" onPress={() => router.push("/clients")} />
              </>
            )}
            <SettingRow icon="flag-outline" label="Budgets, goals and bills" onPress={() => router.push("/planner")} />
            <SettingRow icon="document-text-outline" label="Monthly report" onPress={() => router.push("/report")} value="Share a PDF of any month" />
          </Card>
        </Reveal>

        {isSalary ? <SalaryCheckIn always source="profile" /> : null}

        <Reveal index={2}>
          <SectionHeader title="Preferences" />
          <Card style={styles.group}>
            <SettingRow
              icon="moon-outline"
              label="Dark mode"
              right={
                <Switch
                  accessibilityLabel="Dark mode"
                  onValueChange={async (value) => {
                    setDark(value);
                    const saved = await attempt(() => saveProfile(user!.uid, { darkMode: value }), "Could not save your theme.");
                    if (!saved) setDark(!value);
                  }}
                  disabled={busy}
                  trackColor={{ false: theme.border, true: theme.primary }}
                  value={dark}
                />
              }
            />
            {Platform.OS !== "web" ? (
              <SettingRow
                icon="cloud-upload-outline"
                label="Cloud backup"
                right={
                  <Switch
                    accessibilityLabel="Cloud backup"
                    disabled={busy}
                    onValueChange={(value) => { void attempt(() => setProfileSyncMode(user!.uid, value ? "sync_enabled" : "local_only"), "Could not change backup. Please try again."); }}
                    trackColor={{ false: theme.border, true: theme.primary }}
                    value={syncEnabled}
                  />
                }
                value={syncEnabled ? "New changes upload when you're online" : "Data stays on this device only"}
              />
            ) : null}
          </Card>
        </Reveal>

        {Platform.OS !== "android" ? <IphoneAutomationSetupCard /> : null}
        <PrivacyDataSection />
        <Button icon="log-out-outline" label="Log out" onPress={() => { void attempt(logout, "Could not log out. Please try again."); }} tone="soft" />
      </Screen>

      <Sheet onClose={() => { if (!busy) setEditing(null); }} title={editing ? LABELS[editing] : ""} visible={Boolean(editing)}>
        <Field autoFocus error={error} keyboardType={editing === "salary" ? "decimal-pad" : "default"} label={editing ? LABELS[editing] : ""} maxLength={60} onChangeText={(text) => { setDraft(text); setError(""); }} onSubmitEditing={save} value={draft} />
        <Button label="Save" loading={busy} onPress={save} />
      </Sheet>
      <SalaryDayPickerModal
        onClose={() => setPickingDay(false)}
        onConfirm={async (day) => {
          await attempt(() => saveSalaryProfile({ salaryDate: day, source: "profile-edit" }), "Could not save the salary day.");
          setPickingDay(false);
        }}
        selectedDay={Number(userData?.salaryDate || 1)}
        title="Expected salary day"
        visible={pickingDay}
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  identity: { alignItems: "center", flexDirection: "row", gap: 16 },
  avatar: { alignItems: "center", borderRadius: 22, height: 64, justifyContent: "center", width: 64 },
  initial: { fontSize: 28, fontWeight: "800" },
  name: { color: "#FFFFFF", fontSize: 21, fontWeight: "800" },
  email: { color: "rgba(255,255,255,0.76)", fontSize: 14, marginTop: 4 },
  group: { paddingVertical: 6 },
  row: { alignItems: "center", flexDirection: "row", gap: 14, minHeight: 62, paddingVertical: 8 },
  label: { fontSize: 16, fontWeight: "700" },
  value: { fontSize: 14, lineHeight: 19, marginTop: 2 },
});
