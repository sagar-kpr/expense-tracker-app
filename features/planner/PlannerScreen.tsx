import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Switch, Text, View } from "react-native";

import { getCategoryMeta } from "@/components/categoryMeta";
import { useExpense } from "@/context/ExpenseContext";
import { useTheme } from "@/context/ThemeContext";
import { EXPENSE_CATEGORIES } from "@/features/transactions/categories";
import { useFinance } from "@/features/useFinance";
import { createId } from "@/repositories/shared";
import { remindersSupported, requestReminderPermission } from "@/services/billReminders";
import { type Bill, createBill, getBudgetStatus, getDaysUntil, getNextDueDate, type Goal, markBillPaid } from "@/services/planning";
import { addMoney, normalizeMoneyInput } from "@/services/salaryMath";
import { useAmountVisibilityStore } from "@/store/useAmountVisibilityStore";
import { useCelebration } from "@/store/useCelebration";
import { usePlanningStore } from "@/store/usePlanningStore";
import { Button, Card, Chip, EmptyState, Field, IconButton, IconTile, PressableScale, ProgressBar, Reveal, Screen, Segmented, Sheet } from "@/ui";
import { formatDay } from "@/utils/dates";
import { formatMoney } from "@/utils/money";

type Tab = "budgets" | "goals" | "bills";
type Form =
  | { kind: "budget"; category: string; existing: boolean }
  | { kind: "goal"; goal?: Goal }
  | { kind: "deposit"; goal: Goal }
  | { kind: "bill"; bill?: Bill };

const TABS = [{ value: "budgets", label: "Budgets" }, { value: "goals", label: "Goals" }, { value: "bills", label: "Bills" }] as const;
const DUE = (days: number) => (days < 0 ? `Overdue by ${-days} day${days === -1 ? "" : "s"}` : days === 0 ? "Due today" : days === 1 ? "Due tomorrow" : `Due in ${days} days`);

export default function PlannerScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const { addExpense } = useExpense();
  const { categories, period } = useFinance();
  const hidden = useAmountVisibilityStore((state) => state.hidden);
  const { planning, loaded, update } = usePlanningStore();
  const celebrate = useCelebration((state) => state.show);
  const [tab, setTab] = useState<Tab>("budgets");
  const [form, setForm] = useState<Form | null>(null);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDay, setDueDay] = useState("");
  const [category, setCategory] = useState("Bills");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [paying, setPaying] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const money = (value: number) => (hidden ? "₹ ••••" : formatMoney(value));
  const spentIn = (key: string) => categories.find((item) => item.key === key)?.value || 0;
  const budgets = Object.entries(planning.budgets).sort(([a, aLimit], [b, bLimit]) => spentIn(b) / bLimit - spentIn(a) / aLimit);
  const bills = [...planning.bills].sort((a, b) => getNextDueDate(a).getTime() - getNextDueDate(b).getTime());

  const open = (next: Form) => {
    setError("");
    setNotice("");
    setName(next.kind === "goal" ? next.goal?.name || "" : next.kind === "bill" ? next.bill?.name || "" : "");
    setAmount(String((next.kind === "budget" ? planning.budgets[next.category] : next.kind === "goal" ? next.goal?.target : next.kind === "bill" ? next.bill?.amount : "") || ""));
    setDueDay(next.kind === "bill" && next.bill ? String(next.bill.dueDay) : "");
    setCategory(next.kind === "bill" ? next.bill?.category || "Bills" : next.kind === "budget" ? next.category : "Bills");
    setForm(next);
  };

  const run = async (task: () => Promise<void>, done?: () => void) => {
    setSaving(true);
    try {
      await task();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setForm(null);
      done?.();
    } catch (cause) {
      console.log("Planner save error:", cause);
      setError("Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const save = () => {
    if (!form || saving) return;
    let value: number;

    try {
      value = normalizeMoneyInput(Number(amount.replace(/,/g, "")));
    } catch {
      setError("Enter an amount greater than zero.");
      return;
    }

    const label = name.trim();
    const day = Number(dueDay);

    if ((form.kind === "goal" || form.kind === "bill") && !label) {
      setError("Enter a name.");
      return;
    }
    if (form.kind === "bill" && !(Number.isInteger(day) && day >= 1 && day <= 31)) {
      setError("Enter a due day from 1 to 31.");
      return;
    }

    void run(
      () => update((plan) => {
        if (form.kind === "budget") return { ...plan, budgets: { ...plan.budgets, [category]: value } };
        if (form.kind === "deposit") return { ...plan, goals: plan.goals.map((goal) => (goal.id === form.goal.id ? { ...goal, saved: addMoney(goal.saved, value) } : goal)) };
        if (form.kind === "goal") {
          return form.goal
            ? { ...plan, goals: plan.goals.map((goal) => (goal.id === form.goal?.id ? { ...goal, name: label, target: value } : goal)) }
            : { ...plan, goals: [...plan.goals, { id: createId(), name: label, target: value, saved: 0 }] };
        }
        const details = { name: label, amount: value, category, dueDay: day };
        return form.bill
          ? { ...plan, bills: plan.bills.map((bill) => (bill.id === form.bill?.id ? { ...bill, ...details } : bill)) }
          : { ...plan, bills: [...plan.bills, createBill({ id: createId(), ...details })] };
      }),
      () => {
        if (form.kind !== "deposit") return;
        const { saved, target, name: goalName } = form.goal;
        const reached = saved < target && addMoney(saved, value) >= target;
        celebrate(reached ? "goal" : "saved", reached ? `${goalName}: goal reached!` : "Savings added");
      },
    );
  };

  const remove = () =>
    run(() =>
      update((plan) => {
        if (form?.kind === "budget") {
          const { [form.category]: _removed, ...rest } = plan.budgets;
          return { ...plan, budgets: rest };
        }
        if (form?.kind === "goal") return { ...plan, goals: plan.goals.filter((goal) => goal.id !== form.goal?.id) };
        if (form?.kind === "bill") return { ...plan, bills: plan.bills.filter((bill) => bill.id !== form.bill?.id) };
        return plan;
      }),
    );

  const toggleReminders = async (enabled: boolean) => {
    setNotice("");
    try {
      if (enabled && !(await requestReminderPermission())) {
        setNotice("Allow notifications for this app in your phone's settings, then try again.");
        return;
      }
      await update((plan) => ({ ...plan, billReminders: enabled }));
    } catch (cause) {
      console.log("Bill reminder setting error:", cause);
      setNotice("Could not change reminders. Please try again.");
    }
  };

  const pay = async (bill: Bill) => {
    if (paying) return;
    setPaying(bill.id);
    setNotice("");

    try {
      const result = await addExpense(String(bill.amount), bill.name, bill.category);

      if (result.status === "insufficient-funds") {
        setNotice(`Your balance is ${formatMoney(result.shortfall)} short for ${bill.name}. Add funds first.`);
        return;
      }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      try {
        await update((plan) => ({ ...plan, bills: plan.bills.map((item) => (item.id === bill.id ? markBillPaid(item) : item)) }));
        celebrate("saved", `${bill.name} paid`);
      } catch (cause) {
        console.log("Mark bill paid error:", cause);
        setNotice(`${bill.name} was added to your expenses, but it could not be marked as paid. Don't pay it again.`);
      }
    } catch (cause) {
      console.log("Pay bill error:", cause);
      setNotice(`Could not record ${bill.name}. Please try again.`);
    } finally {
      setPaying(null);
    }
  };

  const add = () => {
    if (tab === "goals") return open({ kind: "goal" });
    if (tab === "bills") return open({ kind: "bill" });
    open({ kind: "budget", category: EXPENSE_CATEGORIES.find((item) => !planning.budgets[item]) || "Food", existing: false });
  };

  const isEditing = (form?.kind === "budget" && form.existing) || (form?.kind === "goal" && form.goal) || (form?.kind === "bill" && form.bill);
  const formTitle = form?.kind === "deposit" ? `Add to ${form.goal.name}` : form ? `${isEditing ? "Edit" : "New"} ${form.kind}` : "";

  return (
    <>
      <Screen eyebrow={period.label} onBack={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)"))} right={loaded ? <IconButton icon="add" label={`Add ${tab.slice(0, -1)}`} onPress={add} /> : null} title="Your plan">
        <Segmented onChange={setTab} options={TABS} value={tab} />
        {notice ? <Reveal><Text accessibilityLiveRegion="polite" style={[styles.notice, { backgroundColor: theme.warningSoft, color: theme.text }]}>{notice}</Text></Reveal> : null}

        {tab === "bills" && remindersSupported && loaded ? (
          <Reveal>
            <Card style={styles.row}>
              <IconTile color={theme.primary} icon="notifications" />
              <View style={styles.flex}>
                <Text style={[styles.name, { color: theme.text }]}>Remind me</Text>
                <Text style={[styles.meta, { color: theme.subText }]}>At 9 am, the day before and the day it’s due</Text>
              </View>
              <Switch accessibilityLabel="Bill reminders" onValueChange={(value) => { void toggleReminders(value); }} trackColor={{ false: theme.border, true: theme.primary }} value={Boolean(planning.billReminders)} />
            </Card>
          </Reveal>
        ) : null}

        <View key={tab} style={styles.list}>
          {tab === "budgets" ? (
            budgets.length === 0 ? <EmptyState action="Set a budget" icon="speedometer-outline" onPress={add} text="Choose a limit for a category, and we'll tell you before you cross it." title="No budgets yet" /> :
            budgets.map(([key, limit], index) => {
              const spent = spentIn(key);
              const status = getBudgetStatus(spent, limit);
              const color = status.state === "over" ? theme.danger : status.state === "near" ? theme.warning : theme.primary;
              const meta = getCategoryMeta(key);
              return (
                <Reveal key={key} index={index}>
                  <PressableScale accessibilityHint="Edit budget" onPress={() => open({ kind: "budget", category: key, existing: true })}>
                    <Card style={styles.card}>
                      <View style={styles.row}>
                        <IconTile color={meta.color} icon={meta.icon} />
                        <View style={styles.flex}>
                          <Text style={[styles.name, { color: theme.text }]}>{key}</Text>
                          <Text style={[styles.meta, { color: theme.subText }]}>{money(spent)} of {money(limit)}</Text>
                        </View>
                        <Text style={[styles.strong, { color }]}>{status.state === "over" ? "Over" : `${Math.round(status.ratio * 100)}%`}</Text>
                      </View>
                      <ProgressBar color={color} delay={index * 80} label={`${key} budget used`} progress={status.ratio} trackColor={theme.elevated} />
                    </Card>
                  </PressableScale>
                </Reveal>
              );
            })
          ) : tab === "goals" ? (
            planning.goals.length === 0 ? <EmptyState action="Create a goal" icon="flag-outline" onPress={add} text="Save towards a trip, a phone or an emergency fund." title="No goals yet" /> :
            planning.goals.map((goal, index) => {
              const ratio = goal.target > 0 ? goal.saved / goal.target : 0;
              return (
                <Reveal key={goal.id} index={index}>
                  <Card style={styles.card}>
                    <PressableScale accessibilityHint="Edit goal" onPress={() => open({ kind: "goal", goal })} style={styles.row}>
                      <IconTile color={theme.primary} icon={ratio >= 1 ? "trophy" : "flag"} />
                      <View style={styles.flex}>
                        <Text style={[styles.name, { color: theme.text }]}>{goal.name}</Text>
                        <Text style={[styles.meta, { color: theme.subText }]}>{money(goal.saved)} of {money(goal.target)}</Text>
                      </View>
                      <Text style={[styles.strong, { color: theme.primary }]}>{Math.floor(ratio * 100)}%</Text>
                    </PressableScale>
                    <ProgressBar color={theme.primary} delay={index * 80} label={`${goal.name} progress`} progress={ratio} trackColor={theme.elevated} />
                    {ratio >= 1 ? <Text style={[styles.meta, { color: theme.primary, fontWeight: "700" }]}>Goal reached!</Text> : <Button icon="add" label="Add savings" onPress={() => open({ kind: "deposit", goal })} tone="soft" />}
                  </Card>
                </Reveal>
              );
            })
          ) : bills.length === 0 ? (
            <EmptyState action="Add a bill" icon="calendar-outline" onPress={add} text="Add rent, recharges and subscriptions to see what's due next." title="No bills yet" />
          ) : (
            bills.map((bill, index) => {
              const due = getNextDueDate(bill);
              const days = getDaysUntil(due);
              const meta = getCategoryMeta(bill.category);
              return (
                <Reveal key={bill.id} index={index}>
                  <Card style={styles.card}>
                    <PressableScale accessibilityHint="Edit bill" onPress={() => open({ kind: "bill", bill })} style={styles.row}>
                      <IconTile color={meta.color} icon={meta.icon} />
                      <View style={styles.flex}>
                        <Text style={[styles.name, { color: theme.text }]}>{bill.name}</Text>
                        <Text style={[styles.meta, { color: days < 0 ? theme.danger : days <= 3 ? theme.warning : theme.subText }]}>{DUE(days)} · {formatDay(due)}</Text>
                      </View>
                      <Text style={[styles.strong, { color: theme.text }]}>{money(bill.amount)}</Text>
                    </PressableScale>
                    <Button disabled={Boolean(paying)} icon="checkmark" label="Mark as paid" loading={paying === bill.id} onPress={() => pay(bill)} tone={days <= 3 ? "primary" : "soft"} />
                  </Card>
                </Reveal>
              );
            })
          )}
        </View>
      </Screen>

      <Sheet onClose={() => { if (!saving) setForm(null); }} title={formTitle} visible={Boolean(form)}>
        {form?.kind === "goal" || form?.kind === "bill" ? <Field label="Name" maxLength={60} onChangeText={(text) => { setName(text); setError(""); }} placeholder={form.kind === "goal" ? "New phone" : "House rent"} value={name} /> : null}
        <Field keyboardType="decimal-pad" label={form?.kind === "goal" ? "Target amount" : form?.kind === "budget" ? "Limit" : "Amount"} onChangeText={(text) => { setAmount(text); setError(""); }} placeholder="₹0" value={amount} />
        {form?.kind === "bill" ? <Field keyboardType="number-pad" label="Due day of the month" maxLength={2} onChangeText={(text) => { setDueDay(text); setError(""); }} placeholder="1 to 31" value={dueDay} /> : null}
        {(form?.kind === "budget" && !form.existing) || form?.kind === "bill" ? (
          <View style={{ gap: 10 }}>
            <Text style={[styles.meta, { color: theme.subText, fontWeight: "700" }]}>Category</Text>
            <View style={styles.wrap}>{EXPENSE_CATEGORIES.map((item) => <Chip key={item} icon={getCategoryMeta(item).icon} label={item} onPress={() => setCategory(item)} selected={item === category} />)}</View>
          </View>
        ) : null}
        {form?.kind === "deposit" ? <Text style={[styles.meta, { color: theme.subText }]}>This tracks your goal only. It doesn’t change your balance.</Text> : null}
        {error ? <Text accessibilityLiveRegion="polite" style={{ color: theme.danger, fontSize: 14 }}>{error}</Text> : null}
        <Button label="Save" loading={saving} onPress={save} />
        {isEditing ? <Button disabled={saving} label="Remove" onPress={remove} tone="danger" /> : null}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  list: { gap: 12 },
  card: { gap: 15 },
  row: { alignItems: "center", flexDirection: "row", gap: 13 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  name: { fontSize: 16, fontWeight: "800" },
  meta: { fontSize: 14, fontVariant: ["tabular-nums"], lineHeight: 20, marginTop: 2 },
  strong: { fontSize: 16, fontVariant: ["tabular-nums"], fontWeight: "800" },
  notice: { borderRadius: 16, fontSize: 14, fontWeight: "600", lineHeight: 21, overflow: "hidden", padding: 14 },
});
