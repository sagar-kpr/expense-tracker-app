import * as Haptics from "expo-haptics";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import SalaryArrivalModal from "@/components/SalaryArrivalModal";
import { useAuth } from "@/context/AuthContext";
import { useSalary } from "@/context/SalaryContext";
import { useTheme } from "@/context/ThemeContext";
import { getSalaryArrivalWindow } from "@/services/salaryLedger";
import { Button, Card, IconTile, Reveal } from "@/ui";

/** Asks once per cycle whether the salary arrived, without blocking the screen. */
export default function SalaryCheckIn({ source, always = false }: { source: string; always?: boolean }) {
  const { theme } = useTheme();
  const { userData } = useAuth();
  const { confirmSalaryArrival, getCurrentArrivalStatus } = useSalary();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const status = getCurrentArrivalStatus();
  const window = getSalaryArrivalWindow({ profile: userData || {}, referenceDate: new Date() });

  if (!always && !status.needsConfirmation) {
    return null;
  }

  return (
    <Reveal>
      <Card style={status.needsConfirmation ? { backgroundColor: theme.primarySoft, borderColor: theme.primarySoft } : undefined}>
        <View style={styles.row}>
          <IconTile color={theme.primary} icon="wallet" />
          <View style={styles.text}>
            <Text style={[styles.title, { color: theme.text }]}>{status.needsConfirmation ? "Has your salary arrived?" : "Salary arrival"}</Text>
            <Text style={[styles.body, { color: theme.subText }]}>
              {status.needsConfirmation ? "Confirm it to start your new cycle." : status.confirmed ? "Confirmed for this cycle." : "Record it if your salary came early."}
            </Text>
          </View>
        </View>
        {error ? <Text accessibilityLiveRegion="polite" style={{ color: theme.danger, marginTop: 12 }}>{error}</Text> : null}
        <Button label={status.confirmed ? "Update arrival" : "Yes, it arrived"} onPress={() => { setError(""); setOpen(true); }} style={{ marginTop: 16 }} tone={status.needsConfirmation ? "primary" : "soft"} />
      </Card>
      <SalaryArrivalModal
        initialDate={new Date()}
        initialSalary={Number(userData?.salary || 0)}
        maximumDate={window.maximumDate}
        minimumDate={window.minimumDate}
        onClose={() => setOpen(false)}
        onConfirm={async (arrivedAtMs, salary) => {
          try {
            setSaving(true);
            await confirmSalaryArrival({ arrivedAtMs, salary, source });
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          } catch (cause) {
            console.log("Salary arrival error:", cause);
            setError("Could not confirm the salary. Check the date and try again.");
          } finally {
            setSaving(false);
            setOpen(false);
          }
        }}
        saving={saving}
        visible={open}
      />
    </Reveal>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: "center", flexDirection: "row", gap: 14 },
  text: { flex: 1, gap: 3 },
  title: { fontSize: 16, fontWeight: "800" },
  body: { fontSize: 14, lineHeight: 20 },
});
