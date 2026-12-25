import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { useTheme } from "@/context/ThemeContext";
import { createId } from "@/repositories/shared";
import { type Bill, createBill } from "@/services/planning";
import { normalizeMoneyInput } from "@/services/salaryMath";
import { usePlanningStore } from "@/store/usePlanningStore";
import { Button, Chip, Field, Sheet } from "@/ui";

type Kind = "subscription" | "loan" | "bill";
export type FormTarget = { bill?: Bill; kind: Kind };

const KINDS = [["subscription", "Subscription", "repeat"], ["loan", "Loan / EMI", "business-outline"], ["bill", "Other bill", "receipt-outline"]] as const;
const inRange = (value: number, min: number, max: number) => Number.isInteger(value) && value >= min && value <= max;

export default function SubscriptionForm({ target, onClose, onRemoved }: { target: FormTarget | null; onClose: () => void; onRemoved?: () => void }) {
  const { theme } = useTheme();
  const update = usePlanningStore((state) => state.update);
  const [kind, setKind] = useState<Kind>("subscription");
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDay, setDueDay] = useState("");
  const [yearly, setYearly] = useState(false);
  const [dueMonth, setDueMonth] = useState("");
  const [total, setTotal] = useState("");
  const [paid, setPaid] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!target) return;
    const { bill } = target;
    setKind(target.kind);
    setName(bill?.name || "");
    setAmount(bill ? String(bill.amount) : "");
    setDueDay(bill ? String(bill.dueDay) : "");
    setYearly(Boolean(bill?.dueMonth));
    setDueMonth(bill?.dueMonth ? String(bill.dueMonth) : "");
    setTotal(bill?.instalments ? String(bill.instalments) : "");
    setPaid(bill?.instalmentsPaid ? String(bill.instalmentsPaid) : "");
    setError("");
  }, [target]);

  const change = (set: (value: string) => void) => (value: string) => {
    set(value);
    setError("");
  };

  const run = async (task: () => Promise<void>, done?: () => void) => {
    setSaving(true);
    try {
      await task();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onClose();
      done?.();
    } catch (cause) {
      console.log("Subscription save error:", cause);
      setError("Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const save = () => {
    if (!target || saving) return;
    const isYearly = yearly && kind !== "loan";
    const [day, month, count, done] = [Number(dueDay), Number(dueMonth), Number(total || 0), Number(paid || 0)];
    let value: number;

    if (!name.trim()) return setError("Enter a name.");
    try {
      value = normalizeMoneyInput(Number(amount.replace(/,/g, "")));
    } catch {
      return setError("Enter an amount greater than zero.");
    }
    if (!inRange(day, 1, 31)) return setError("Enter a due day from 1 to 31.");
    if (isYearly && !inRange(month, 1, 12)) return setError("Enter a month from 1 to 12.");
    if (kind === "loan" && (!inRange(count, 0, 600) || !inRange(done, 0, 600))) return setError("Enter the number of EMIs, or leave it empty.");
    if (kind === "loan" && done > count) return setError(count ? "EMIs paid can't be more than the total." : "Enter the total number of EMIs too.");

    const { bill } = target;
    const details = {
      name: name.trim(),
      amount: value,
      dueDay: day,
      category: bill?.category || "Bills",
      ...(bill?.party ? { party: bill.party } : {}),
      ...(bill?.cancelledAt ? { cancelledAt: bill.cancelledAt } : {}),
      ...(kind === "bill" ? {} : { kind }),
      ...(isYearly ? { dueMonth: month } : {}),
      ...(kind === "loan" && count ? { instalments: count, instalmentsPaid: done } : {}),
    };
    // A new schedule starts fresh. Otherwise the paid months stay as they are.
    const sameSchedule = bill && bill.dueMonth === (isYearly ? month : undefined);
    const next: Bill = sameSchedule ? { id: bill.id, ...details, ...(bill.paidThrough ? { paidThrough: bill.paidThrough } : {}) } : createBill({ id: bill?.id || createId(), ...details });

    void run(() => update((plan) => ({ ...plan, bills: bill ? plan.bills.map((item) => (item.id === bill.id ? next : item)) : [...plan.bills, next] })));
  };

  const remove = () => run(() => update((plan) => ({ ...plan, bills: plan.bills.filter((item) => item.id !== target?.bill?.id) })), onRemoved);

  return (
    <Sheet onClose={() => { if (!saving) onClose(); }} title={target?.bill ? `Edit ${target.bill.name}` : "Add new"} visible={Boolean(target)}>
      <View style={styles.wrap}>
        {KINDS.map(([value, label, icon]) => <Chip key={value} icon={icon} label={label} onPress={() => setKind(value)} selected={kind === value} />)}
      </View>
      <Field label="Name" maxLength={60} onChangeText={change(setName)} placeholder={kind === "loan" ? "Home loan" : kind === "bill" ? "House rent" : "Netflix"} value={name} />
      <Field keyboardType="decimal-pad" label={kind === "loan" ? "EMI amount" : "Amount"} onChangeText={change(setAmount)} placeholder="₹0" value={amount} />
      {kind !== "loan" ? (
        <View style={styles.wrap}>
          <Chip label="Every month" onPress={() => setYearly(false)} selected={!yearly} />
          <Chip label="Every year" onPress={() => setYearly(true)} selected={yearly} />
        </View>
      ) : null}
      <View style={styles.pair}>
        <View style={styles.flex}><Field keyboardType="number-pad" label="Due day" maxLength={2} onChangeText={change(setDueDay)} placeholder="1 to 31" value={dueDay} /></View>
        {yearly && kind !== "loan" ? <View style={styles.flex}><Field keyboardType="number-pad" label="Month" maxLength={2} onChangeText={change(setDueMonth)} placeholder="1 to 12" value={dueMonth} /></View> : null}
      </View>
      {kind === "loan" ? (
        <View style={{ gap: 8 }}>
          <View style={styles.pair}>
            <View style={styles.flex}><Field keyboardType="number-pad" label="Total EMIs" maxLength={3} onChangeText={change(setTotal)} placeholder="24" value={total} /></View>
            <View style={styles.flex}><Field keyboardType="number-pad" label="Already paid" maxLength={3} onChangeText={change(setPaid)} placeholder="8" value={paid} /></View>
          </View>
          <Text style={[styles.hint, { color: theme.subText }]}>Optional. Shows how much of the loan is left.</Text>
        </View>
      ) : null}
      {error ? <Text accessibilityLiveRegion="polite" style={{ color: theme.danger, fontSize: 14 }}>{error}</Text> : null}
      <Button label="Save" loading={saving} onPress={save} />
      {target?.bill ? <Button disabled={saving} label="Remove" onPress={remove} tone="danger" /> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  pair: { flexDirection: "row", gap: 12 },
  hint: { fontSize: 13, lineHeight: 19 },
});
