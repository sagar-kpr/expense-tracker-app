import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { StyleSheet, Text } from "react-native";

import { useTheme } from "@/context/ThemeContext";
import { type Upcoming, usePayBill } from "@/features/subscriptions/usePayBill";
import { useAmountVisibilityStore } from "@/store/useAmountVisibilityStore";
import { Button, Sheet } from "@/ui";
import { formatMoney } from "@/utils/money";

/** Asks whether the payment still has to be added, so money is never taken off twice or missed. */
export default function PaySheet({ item, onClose }: { item: Upcoming | null; onClose: () => void }) {
  const { theme } = useTheme();
  const hidden = useAmountVisibilityStore((state) => state.hidden);
  const payBill = usePayBill();
  const [busy, setBusy] = useState<"add" | "mark" | null>(null);
  const [error, setError] = useState("");
  const amount = item && !hidden ? formatMoney(item.bill.amount) : "this payment";

  useEffect(() => {
    if (item) setError("");
  }, [item]);

  const pay = async (withExpense: boolean) => {
    if (!item || busy) return;
    setBusy(withExpense ? "add" : "mark");
    setError("");
    try {
      const message = await payBill(item, withExpense);
      if (message) {
        setError(message);
        return;
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onClose();
    } catch (cause) {
      console.log("Pay error:", cause);
      setError("Could not save. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Sheet onClose={() => { if (!busy) onClose(); }} title={item ? `You paid ${item.bill.name}` : ""} visible={Boolean(item)}>
      <Text style={[styles.question, { color: theme.text }]}>Add {amount} to your expenses?</Text>
      <Text style={[styles.info, { color: theme.subText }]}>Choose “already added” if it is in your history. If its bank message comes later, reject that one in Review.</Text>
      {error ? <Text accessibilityLiveRegion="polite" style={{ color: theme.danger, fontSize: 14 }}>{error}</Text> : null}
      <Button disabled={Boolean(busy)} label="Yes, add it" loading={busy === "add"} onPress={() => { void pay(true); }} />
      <Button disabled={Boolean(busy)} label="No, already added" loading={busy === "mark"} onPress={() => { void pay(false); }} tone="soft" />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  question: { fontSize: 17, fontWeight: "800" },
  info: { fontSize: 14, lineHeight: 21 },
});
