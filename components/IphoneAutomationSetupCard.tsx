import * as Clipboard from "expo-clipboard";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { useEffect, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";

import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { db } from "@/firebase";
import { createId } from "@/repositories/shared";
import { Button, Card, SectionHeader } from "@/ui";

const WORKER_BASE_URL = "https://expense-tracker-sms-ai.expense-tracker-sagar.workers.dev";
const STEPS = [
  "Copy your personal link.",
  "Open Shortcuts and create a Message automation.",
  "Use a trigger word such as debited or credited.",
  "Add Get Contents of URL, and paste the link.",
  'Set the method to POST with a JSON body: "message" containing the full SMS text.',
];

/** The link holds a private token. Creating a new link makes the old one stop working. */
export default function IphoneAutomationSetupCard() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const [token, setToken] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!user?.uid || Platform.OS === "android") return;

    return onSnapshot(
      doc(db, "users", user.uid),
      (snapshot) => setToken((snapshot.data()?.automationToken as string | undefined) || null),
      (error) => console.log("Automation link error:", error),
    );
  }, [user?.uid]);

  if (Platform.OS === "android" || !user?.uid) {
    return null;
  }

  const createLink = async () => {
    setBusy(true);
    setNotice("");
    try {
      await setDoc(doc(db, "users", user.uid), { automationToken: `${createId()}${createId()}`.replace(/-/g, "") }, { merge: true });
      setNotice("Link ready. Copy it into your automation.");
      setConfirming(false);
    } catch (error) {
      console.log("Create automation link error:", error);
      setNotice("Could not create the link. Check your connection.");
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    await Clipboard.setStringAsync(`${WORKER_BASE_URL}/api/${user.uid}/pending-transactions?token=${token}`);
    setNotice("Copied. Keep this link private.");
  };

  return (
    <View>
      <SectionHeader title="Detect bank SMS on iPhone" />
      <Card style={styles.card}>
        {STEPS.map((step, index) => (
          <View key={step} style={styles.step}>
            <Text style={[styles.number, { color: theme.primary }]}>{index + 1}</Text>
            <Text style={[styles.text, { color: theme.subText }]}>{step}</Text>
          </View>
        ))}
        {notice ? <Text accessibilityLiveRegion="polite" style={[styles.text, { color: theme.text, flex: 0, fontWeight: "700" }]}>{notice}</Text> : null}
        {confirming ? <Text style={[styles.text, { color: theme.text, flex: 0 }]}>Your current automation will stop until you paste the new link into it.</Text> : null}
        {token && !confirming ? <Button icon="copy-outline" label="Copy link" onPress={() => { void copyLink(); }} /> : null}
        <Button icon="key-outline" label={confirming ? "Yes, create new link" : token ? "Replace link" : "Create secure link"} loading={busy} onPress={() => (confirming ? createLink() : setConfirming(true))} tone={token || confirming ? "soft" : "primary"} />
        {confirming ? <Button label="Cancel" onPress={() => setConfirming(false)} tone="soft" /> : null}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 13 },
  step: { flexDirection: "row", gap: 12 },
  number: { fontSize: 15, fontWeight: "800", width: 16 },
  text: { flex: 1, fontSize: 14, lineHeight: 21 },
});
