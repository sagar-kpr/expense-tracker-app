import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { getCategoryMeta } from "@/components/categoryMeta";
import { useAuth } from "@/context/AuthContext";
import { type PendingTransaction, usePendingTransactions } from "@/context/PendingTransactionContext";
import { useTheme } from "@/context/ThemeContext";
import { getExpenseCategories, getIncomeCategories } from "@/features/transactions/categories";
import { normalizeMoneyInput } from "@/services/salaryMath";
import { useCelebration } from "@/store/useCelebration";
import { Button, Chip, Field, Segmented, Sheet } from "@/ui";
import { toDate } from "@/utils/dates";
import { formatMoney } from "@/utils/money";

export default function ReviewDetails({ item, onClose, onReject }: { item: PendingTransaction | null; onClose: () => void; onReject: (item: PendingTransaction) => void }) {
  const { theme } = useTheme();
  const { userData } = useAuth();
  const { approvePendingTransaction, approvePendingTransactionWithFunds, updatePendingTransaction } = usePendingTransactions();
  const celebrate = useCelebration((state) => state.show);
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Other");
  const [type, setType] = useState<"expense" | "income">("expense");
  const [shortfall, setShortfall] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isSalary = userData?.type !== "self-employed";
  const base = type === "expense" ? getExpenseCategories() : getIncomeCategories(isSalary);
  const categories = base.includes(category) ? base : [category, ...base];

  useEffect(() => {
    if (!item) return;
    setAmount(String(item.amount));
    setDescription(item.description || "");
    setCategory(item.category || "Other");
    setType(item.type || "expense");
    setShortfall(null);
    setError("");
  }, [item]);

  const approve = async (funds?: number) => {
    if (!item || busy) return;
    let value: number;

    try {
      value = normalizeMoneyInput(Number(amount));
    } catch {
      setError("Enter an amount greater than zero.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const edited: PendingTransaction = { ...item, amount: value, category, description: description.trim(), type };
      const changed = value !== item.amount || category !== (item.category || "Other") || edited.description !== (item.description || "") || type !== (item.type || "expense");

      if (changed) {
        // The note replaces the original message once the user edits it.
        edited.rawMessage = undefined;
        await updatePendingTransaction(item.id, { amount: value, category, description: edited.description, type });
      }

      const result = funds ? await approvePendingTransactionWithFunds(edited, funds) : await approvePendingTransaction(edited);

      if (result.status === "insufficient-funds") {
        setShortfall(result.shortfall);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
        return;
      }

      celebrate("saved", result.status === "salary-confirmed" ? "Salary confirmed" : "Approved");
      onClose();
    } catch (cause) {
      console.log("Approve error:", cause);
      setError(cause instanceof Error && /read-only/.test(cause.message) ? "This belongs to a finished cycle, so it can only be rejected." : "Could not approve. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet onClose={() => { if (!busy) onClose(); }} title="Review" visible={Boolean(item)}>
      <Text style={{ color: theme.subText, fontSize: 14 }}>{toDate(item?.createdAt as string)?.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</Text>
      <Segmented onChange={(next) => { setType(next); setCategory(next === "expense" ? "Other" : getIncomeCategories(isSalary)[0]); setShortfall(null); }} options={[{ value: "expense", label: "Money out" }, { value: "income", label: "Money in" }] as const} value={type} />
      <Field error={error} keyboardType="decimal-pad" label="Amount (₹)" onChangeText={(text) => { setAmount(text.replace(/[^0-9.]/g, "")); setShortfall(null); setError(""); }} value={amount} />
      <Field label="Note" maxLength={300} multiline onChangeText={setDescription} style={{ minHeight: 84, paddingVertical: 14, textAlignVertical: "top" }} value={description} />
      <View style={styles.wrap}>{categories.map((name) => <Chip key={name} icon={getCategoryMeta(name).icon} label={name} onPress={() => setCategory(name)} selected={name === category} />)}</View>
      {shortfall !== null ? (
        <View style={[styles.notice, { backgroundColor: theme.warningSoft }]}>
          <Text style={{ color: theme.text, fontSize: 14, fontWeight: "600", lineHeight: 21 }}>This is {formatMoney(shortfall)} more than your balance. Did you get extra money?</Text>
          <Button label={`Add ${formatMoney(shortfall)} and approve`} loading={busy} onPress={() => { void approve(shortfall); }} />
        </View>
      ) : null}
      <View style={styles.actions}>
        <Button disabled={busy} label="Reject" onPress={() => { if (item) onReject(item); }} style={styles.action} tone="danger" />
        <Button label="Approve" loading={busy} onPress={() => { void approve(); }} style={styles.action} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  notice: { borderRadius: 18, gap: 14, padding: 16 },
  actions: { flexDirection: "row", gap: 12 },
  action: { flex: 1 },
});
