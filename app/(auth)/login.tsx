import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import AuthScreen, { FormMessage } from "@/features/auth/AuthScreen";
import { getAuthMessage } from "@/features/auth/authErrors";
import { Button, Field, PressableScale } from "@/ui";

export default function LoginScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const { loginWithEmail, forgotPassword } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const clear = () => {
    setError("");
    setNotice("");
  };

  const submit = async () => {
    if (busy) return;
    clear();
    if (!email.trim() || !password) return setError("Enter your email and password.");

    setBusy(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    try {
      await loginWithEmail(email.trim(), password);
    } catch (cause) {
      setError(getAuthMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    clear();
    if (!email.trim()) return setError("Enter your email first.");
    try {
      await forgotPassword(email.trim());
      setNotice("Check your email for a link to reset your password.");
    } catch (cause) {
      setError(getAuthMessage(cause));
    }
  };

  return (
    <AuthScreen onBack={() => (router.canGoBack() ? router.back() : router.replace("/(auth)/welcome"))} subtitle="Log in to see your money." title="Welcome back">
      <Field autoCapitalize="none" autoComplete="email" autoCorrect={false} keyboardType="email-address" label="Email" onChangeText={(text) => { setEmail(text); clear(); }} placeholder="you@example.com" value={email} />
      <Field autoCapitalize="none" autoComplete="current-password" label="Password" onChangeText={(text) => { setPassword(text); clear(); }} onSubmitEditing={submit} secureTextEntry={!showPassword} value={password} />
      <View style={styles.links}>
        <PressableScale hitSlop={10} onPress={() => setShowPassword(!showPassword)}><Text style={[styles.link, { color: theme.primary }]}>{showPassword ? "Hide password" : "Show password"}</Text></PressableScale>
        <PressableScale hitSlop={10} onPress={reset}><Text style={[styles.link, { color: theme.primary }]}>Forgot password?</Text></PressableScale>
      </View>
      <FormMessage text={error} />
      <FormMessage text={notice} tone="primary" />
      <Button label="Log in" loading={busy} onPress={submit} trailingIcon="arrow-forward" />
      <PressableScale hitSlop={8} onPress={() => router.replace("/(auth)/signup")} style={{ alignSelf: "center" }}>
        <Text style={[styles.link, { color: theme.subText }]}>New here? <Text style={{ color: theme.primary }}>Create account</Text></Text>
      </PressableScale>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  links: { flexDirection: "row", justifyContent: "space-between" },
  link: { fontSize: 14, fontWeight: "700" },
});
