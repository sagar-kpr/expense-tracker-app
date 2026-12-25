import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text } from "react-native";

import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { getAuthMessage, isEmailError } from "@/features/auth/authErrors";
import StepFlow from "@/features/auth/StepFlow";
import { Field, PressableScale } from "@/ui";

export default function SignupScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const { signup } = useAuth();
  const [step, setStep] = useState(0);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const next = async () => {
    if (busy) return;
    setError("");

    if (step === 0) {
      if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter a valid email address.");
      return setStep(1);
    }
    if (password.length < 6) return setError("Use at least 6 characters for your password.");

    setBusy(true);
    try {
      await signup(email.trim(), password);
    } catch (cause) {
      if (isEmailError(cause)) setStep(0);
      setError(getAuthMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <StepFlow
      action={step ? "Create account" : "Continue"}
      busy={busy}
      card={{ name: email.trim() || undefined, detail: password ? "•".repeat(Math.min(password.length, 14)) : undefined, icon: step ? "lock-closed" : "mail" }}
      error={error}
      footer={
        <PressableScale hitSlop={8} onPress={() => router.replace("/(auth)/login")} style={styles.footer}>
          <Text style={[styles.text, { color: theme.subText }]}>Already have an account? <Text style={{ color: theme.primary }}>Log in</Text></Text>
        </PressableScale>
      }
      heading="Create account"
      onBack={() => { setError(""); if (step) setStep(0); else if (router.canGoBack()) router.back(); else router.replace("/(auth)/welcome"); }}
      onNext={next}
      step={step}
      subtitle={step ? "Use at least 6 characters." : "You'll use this to log in."}
      title={step ? "Create a password" : "What's your email?"}
      total={2}
    >
      {step ? (
        <>
          <Field autoCapitalize="none" autoComplete="new-password" autoFocus label="Password" onChangeText={(text) => { setPassword(text); setError(""); }} onSubmitEditing={next} secureTextEntry={!visible} value={password} />
          <PressableScale hitSlop={8} onPress={() => setVisible(!visible)} style={{ alignSelf: "flex-start" }}><Text style={[styles.text, { color: theme.primary }]}>{visible ? "Hide password" : "Show password"}</Text></PressableScale>
        </>
      ) : (
        <Field autoCapitalize="none" autoComplete="email" autoCorrect={false} autoFocus keyboardType="email-address" label="Email" onChangeText={(text) => { setEmail(text); setError(""); }} onSubmitEditing={next} placeholder="you@example.com" value={email} />
      )}
    </StepFlow>
  );
}

const styles = StyleSheet.create({
  footer: { alignSelf: "center", minHeight: 30, justifyContent: "center" },
  text: { fontSize: 14, fontWeight: "700" },
});
