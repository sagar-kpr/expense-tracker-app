import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { type ReactNode, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { completeBusinessSetup, completeSalarySetup } from "@/features/auth/completeSetup";
import StepFlow from "@/features/auth/StepFlow";
import { normalizeMoneyInput } from "@/services/salaryMath";
import { useOnboardingStore } from "@/store/useOnboardingStore";
import { Field, IconTile, PressableScale } from "@/ui";

type AccountType = "salary" | "business";
type StepKey = "type" | "name" | "salary" | "payday" | "business";

const TYPES = [
  { value: "salary", icon: "briefcase", title: "I get a salary", text: "See what's left until your next payday." },
  { value: "business", icon: "storefront", title: "I work for myself", text: "See income, expenses and monthly profit." },
] as const;

const ordinal = (day: number) => {
  const suffix = day % 100 >= 11 && day % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][day % 10] || "th";

  return `${day}${suffix}`;
};
const groupDigits = (value: string) => (value ? Number(value).toLocaleString("en-IN") : "");

/** First-time setup. A known type skips the first question. */
export default function SetupFlow({ initialType }: { initialType?: AccountType }) {
  const router = useRouter();
  const { theme } = useTheme();
  const { user, userData } = useAuth();
  const setShowSuccess = useOnboardingStore((state) => state.setShowSuccess);
  const [type, setType] = useState<AccountType>(initialType || "salary");
  const [name, setName] = useState(userData?.name || "");
  const [salary, setSalary] = useState("");
  const [payday, setPayday] = useState<number | null>(null);
  const [businessName, setBusinessName] = useState(userData?.businessName || "");
  const [index, setIndex] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const steps: StepKey[] = [...(initialType ? [] : (["type"] as const)), "name", ...(type === "salary" ? (["salary", "payday"] as const) : (["business"] as const))];
  const step = steps[index];

  const finish = async () => {
    if (!user || busy) return;
    setBusy(true);
    // Set first, so finishing the profile opens the success screen.
    setShowSuccess(true);

    try {
      if (type === "salary") await completeSalarySetup(user.uid, { name: name.trim(), salary: normalizeMoneyInput(Number(salary)), salaryDate: payday || 1 });
      else await completeBusinessSetup(user.uid, { name: name.trim(), businessName: businessName.trim() });
      router.replace("/(auth)/success");
    } catch (cause) {
      console.log("Setup error:", cause);
      setShowSuccess(false);
      setError("Could not save. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const next = () => {
    const problem = {
      type: "",
      name: name.trim() ? "" : "Enter your name.",
      salary: Number(salary) > 0 ? "" : "Enter your monthly salary.",
      payday: payday ? "" : "Choose your payday.",
      business: businessName.trim() ? "" : "Enter your business name.",
    }[step];

    setError(problem);
    if (problem) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      return;
    }
    if (index < steps.length - 1) setIndex(index + 1);
    else void finish();
  };

  const content: Record<StepKey, { title: string; subtitle: string; body: ReactNode }> = {
    type: {
      title: "How do you earn?",
      subtitle: "We'll set up the right view for you.",
      body: (
        <View style={{ gap: 12 }}>
          {TYPES.map((item) => {
            const selected = item.value === type;
            return (
              <PressableScale key={item.value} accessibilityLabel={item.title} accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={() => setType(item.value)} style={[styles.option, { backgroundColor: selected ? theme.primarySoft : theme.card, borderColor: selected ? theme.primary : theme.border }]}>
                <IconTile color={theme.primary} icon={item.icon} size={48} />
                <View style={styles.flex}>
                  <Text style={[styles.optionTitle, { color: theme.text }]}>{item.title}</Text>
                  <Text style={[styles.optionText, { color: theme.subText }]}>{item.text}</Text>
                </View>
                <Ionicons color={selected ? theme.primary : theme.border} name={selected ? "checkmark-circle" : "ellipse-outline"} size={24} />
              </PressableScale>
            );
          })}
        </View>
      ),
    },
    name: { title: "What's your name?", subtitle: "We'll use it to greet you.", body: <Field autoComplete="name" autoFocus label="Your name" maxLength={60} onChangeText={(text) => { setName(text); setError(""); }} onSubmitEditing={next} returnKeyType="next" value={name} /> },
    salary: { title: "What's your salary?", subtitle: "The amount you receive each month.", body: <Field autoFocus keyboardType="number-pad" label="Monthly salary (₹)" maxLength={14} onChangeText={(text) => { setSalary(text.replace(/\D/g, "").slice(0, 10)); setError(""); }} onSubmitEditing={next} value={groupDigits(salary)} /> },
    payday: {
      title: "When's payday?",
      subtitle: "In shorter months we use the last day.",
      body: (
        <View style={styles.days}>
          {Array.from({ length: 31 }, (_, position) => position + 1).map((day) => (
            <View key={day} style={styles.dayCell}>
              <PressableScale accessibilityLabel={`${ordinal(day)} of the month`} accessibilityState={{ selected: day === payday }} onPress={() => { setPayday(day); setError(""); }} scaleTo={0.86} style={[styles.day, { backgroundColor: day === payday ? theme.primary : theme.card, borderColor: day === payday ? theme.primary : theme.border }]}>
                <Text maxFontSizeMultiplier={1.2} style={[styles.dayText, { color: day === payday ? theme.onPrimary : theme.text }]}>{day}</Text>
              </PressableScale>
            </View>
          ))}
        </View>
      ),
    },
    business: { title: "Name your business", subtitle: "You can change it later in Profile.", body: <Field autoFocus label="Business name" maxLength={60} onChangeText={(text) => { setBusinessName(text); setError(""); }} onSubmitEditing={next} value={businessName} /> },
  };

  return (
    <StepFlow
      action={index === steps.length - 1 ? "Finish" : "Continue"}
      busy={busy}
      card={{
        amount: type === "salary" ? Number(salary) || undefined : undefined,
        badge: type === "salary" && payday ? ordinal(payday) : undefined,
        detail: type === "business" ? businessName || "Business account" : "Salary account",
        icon: type === "salary" ? "briefcase" : "storefront",
        name: name.trim() || undefined,
      }}
      error={error}
      heading="Set up"
      onBack={index > 0 && !busy ? () => { setError(""); setIndex(index - 1); } : undefined}
      onNext={next}
      step={index}
      subtitle={content[step].subtitle}
      title={content[step].title}
      total={steps.length}
    >
      {content[step].body}
    </StepFlow>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  option: { alignItems: "center", borderRadius: 22, borderWidth: 1.5, flexDirection: "row", gap: 14, padding: 15 },
  optionTitle: { fontSize: 16, fontWeight: "800" },
  optionText: { fontSize: 13, lineHeight: 19, marginTop: 2 },
  days: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -3 },
  dayCell: { padding: 3, width: "14.28%" },
  day: { alignItems: "center", borderRadius: 13, borderWidth: 1, height: 42, justifyContent: "center" },
  dayText: { fontSize: 15, fontVariant: ["tabular-nums"], fontWeight: "700" },
});
