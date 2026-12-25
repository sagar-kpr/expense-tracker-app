import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import MoneyText from "@/components/MoneyText";
import { useExpense } from "@/context/ExpenseContext";
import { useSalary } from "@/context/SalaryContext";
import { useTheme } from "@/context/ThemeContext";
import type { ExpenseRecord } from "@/repositories/expenseRepository";
import { getMerchant } from "@/services/transactionTitle";
import { useTransactionSheet } from "@/store/useTransactionSheet";
import { Button, Sheet } from "@/ui";
import { toDate } from "@/utils/dates";

export default function TransactionDetails({ item, startDeleting = false, onClose }: { item: ExpenseRecord | null; startDeleting?: boolean; onClose: () => void }) {
  const { theme } = useTheme();
  const { deleteExpense, expenses } = useExpense();
  const { rebuildCycleSnapshotForExpense } = useSalary();
  const edit = useTransactionSheet((state) => state.open);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!item) return;
    setConfirming(startDeleting);
    setError("");
  }, [item, startDeleting]);

  const remove = async () => {
    if (!item || deleting) return;
    setDeleting(true);
    setError("");

    try {
      await deleteExpense(item);
      await rebuildCycleSnapshotForExpense(item, { remainingExpenses: expenses.filter((expense) => expense.id !== item.id) });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onClose();
    } catch (cause) {
      console.log("Delete transaction error:", cause);
      setError(cause instanceof Error && /read-only/.test(cause.message) ? "Completed salary cycles can't be changed." : "Could not delete. Please try again.");
    } finally {
      setDeleting(false);
    }
  };

  const merchant = getMerchant(item?.description);
  const rows = item
    ? [
        ...(merchant ? [[item.type === "income" ? "From" : "Paid to", merchant]] : []),
        ["Category", item.category || "Other"],
        ["Date", toDate(item.createdAt)?.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) || "Unknown"],
        ["Note", item.description || "None"],
      ]
    : [];

  return (
    <Sheet onClose={onClose} title={confirming ? "Delete transaction?" : item?.type === "income" ? "Money in" : "Expense"} visible={Boolean(item)}>
      {item ? <MoneyText style={[styles.amount, { color: item.type === "income" ? theme.primary : theme.text }]} value={Number(item.amount || 0)} /> : null}
      {confirming ? (
        <Text style={{ color: theme.subText, fontSize: 15, lineHeight: 22 }}>This can’t be undone.</Text>
      ) : (
        rows.map(([label, value]) => (
          <View key={label} style={styles.row}>
            <Text style={[styles.label, { color: theme.subText }]}>{label}</Text>
            <Text selectable style={[styles.value, { color: theme.text }]}>{value}</Text>
          </View>
        ))
      )}
      {error ? <Text accessibilityLiveRegion="polite" style={{ color: theme.danger, fontSize: 14 }}>{error}</Text> : null}
      <View style={styles.actions}>
        <Button label={confirming ? "Keep it" : "Edit"} onPress={() => { if (confirming) { setConfirming(false); } else if (item) { onClose(); edit(item); } }} style={styles.action} tone="soft" />
        <Button label="Delete" loading={deleting} onPress={() => (confirming ? remove() : setConfirming(true))} style={styles.action} tone="danger" />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  amount: { fontSize: 38, fontWeight: "800", letterSpacing: -1 },
  row: { flexDirection: "row", gap: 16 },
  label: { fontSize: 15, width: 84 },
  value: { flex: 1, fontSize: 15, fontWeight: "600", lineHeight: 22 },
  actions: { flexDirection: "row", gap: 12, marginTop: 4 },
  action: { flex: 1 },
});
