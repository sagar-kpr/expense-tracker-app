import { useEffect, useState } from "react";
import { AppState, NativeModules, Platform, StyleSheet, Text } from "react-native";

import { useTheme } from "@/context/ThemeContext";
import { Button, Card } from "@/ui";

const SmsModule = NativeModules.SmsTransactionModule as
  | { isNotificationAccessEnabled?: () => Promise<boolean>; openNotificationAccessSettings?: () => Promise<void> }
  | undefined;

/** Android only: bank messages sent over RCS are readable only with notification access. */
export default function NotificationAccessCard() {
  const { theme } = useTheme();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (Platform.OS !== "android" || !SmsModule?.isNotificationAccessEnabled) return;
    const check = () => {
      SmsModule.isNotificationAccessEnabled?.().then(setEnabled).catch(() => setEnabled(false));
    };

    check();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") check();
    });

    return () => subscription.remove();
  }, []);

  if (enabled !== false || !SmsModule?.openNotificationAccessSettings) return null;

  return (
    <Card style={styles.card}>
      <Text style={[styles.title, { color: theme.text }]}>Some bank messages are missed</Text>
      <Text style={[styles.text, { color: error ? theme.danger : theme.subText }]}>{error || "Allow notification access to also detect bank messages sent as chats."}</Text>
      <Button label="Allow access" onPress={() => { SmsModule.openNotificationAccessSettings?.().catch(() => setError("Could not open settings. Allow it in your phone's settings.")); }} tone="soft" />
    </Card>
  );
}

const styles = StyleSheet.create({ card: { gap: 10 }, title: { fontSize: 16, fontWeight: "800" }, text: { fontSize: 14, lineHeight: 20 } });
