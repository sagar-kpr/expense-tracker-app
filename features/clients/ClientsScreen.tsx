import * as Haptics from "expo-haptics";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Switch, Text, View } from "react-native";

import MoneyText from "@/components/MoneyText";
import { useExpense } from "@/context/ExpenseContext";
import { useTheme } from "@/context/ThemeContext";
import DateField from "@/features/history/DateField";
import { createId } from "@/repositories/shared";
import { remindersSupported, requestReminderPermission } from "@/services/billReminders";
import { type ClientTotal, describeReceivable, fromDateKey, getClientKey, getClientName, getClientTotals, type Receivable, receivePayment, toDateKey } from "@/services/business";
import { getDaysUntil } from "@/services/planning";
import { addMoney, normalizeMoneyInput } from "@/services/salaryMath";
import { useAmountVisibilityStore } from "@/store/useAmountVisibilityStore";
import { useCelebration } from "@/store/useCelebration";
import { usePlanningStore } from "@/store/usePlanningStore";
import { Button, Card, Chip, EmptyState, Field, IconButton, IconTile, PressableScale, ProgressBar, Reveal, Screen, SectionHeader, Segmented, Sheet } from "@/ui";
import { formatRelativeDay, toDate } from "@/utils/dates";
import { formatMoney } from "@/utils/money";

type Tab = "clients" | "owed";
type Range = "month" | "year" | "all";
type Form = { kind: "edit"; item?: Receivable } | { kind: "receive"; item: Receivable };

const TABS = [{ value: "clients", label: "Clients" }, { value: "owed", label: "Owed to you" }] as const;
const RANGES = [{ value: "month", label: "This month" }, { value: "year", label: "This year" }, { value: "all", label: "All time" }] as const;
const dueText = (days: number) => (days < 0 ? `${-days} day${days === -1 ? "" : "s"} late` : days === 0 ? "Due today" : days === 1 ? "Due tomorrow" : `Due in ${days} days`);
const inOneWeek = () => { const date = new Date(); return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 7); };

export default function ClientsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const { theme } = useTheme();
  const { addExpense, expenses } = useExpense();
  const { planning, loaded, update } = usePlanningStore();
  const hidden = useAmountVisibilityStore((state) => state.hidden);
  const celebrate = useCelebration((state) => state.show);
  const [tab, setTab] = useState<Tab>(params.tab === "owed" ? "owed" : "clients");
  const [range, setRange] = useState<Range>("year");
  const [opened, setOpened] = useState<ClientTotal | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [client, setClient] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [due, setDue] = useState(inOneWeek);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const money = (value: number) => (hidden ? "₹ ••••" : formatMoney(value));

  const now = new Date();
  const from = { month: new Date(now.getFullYear(), now.getMonth(), 1), year: new Date(now.getFullYear(), 0, 1), all: new Date(0) }[range];
  const payments = expenses.filter((item) => item.type === "income" && (toDate(item.createdAt)?.getTime() ?? 0) >= from.getTime());
  const clients = getClientTotals(payments);
  const received = clients.reduce((sum, item) => addMoney(sum, item.amount), 0);
  const owed = [...planning.receivables].sort((left, right) => left.dueDate.localeCompare(right.dueDate));
  const owedTotal = owed.reduce((sum, item) => addMoney(sum, item.amount), 0);
  const lateTotal = owed.filter((item) => getDaysUntil(fromDateKey(item.dueDate)) < 0).reduce((sum, item) => addMoney(sum, item.amount), 0);
  const owedBy = (key: string) => owed.filter((item) => getClientKey(item.client) === key).reduce((sum, item) => addMoney(sum, item.amount), 0);

  const open = (next: Form, name = "") => {
    setError("");
    setNotice("");
    setClient(next.item?.client || name);
    setAmount(next.item ? String(next.item.amount) : "");
    setNote(next.item?.note || "");
    setDue(next.item ? fromDateKey(next.item.dueDate) : inOneWeek());
    setForm(next);
  };

  const readAmount = () => {
    try {
      return normalizeMoneyInput(Number(amount.replace(/,/g, "")));
    } catch {
      setError("Enter an amount greater than zero.");
      return null;
    }
  };

  const save = async (change: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await change();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setForm(null);
    } catch (cause) {
      console.log("Receivable save error:", cause);
      setError("Could not save. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const submitEdit = () => {
    if (form?.kind !== "edit") return;
    if (!client.trim()) return setError("Enter the client's name.");
    const value = readAmount();
    if (value === null) return;
    const item: Receivable = { id: form.item?.id || createId(), client: client.trim(), amount: value, dueDate: toDateKey(due), ...(note.trim() ? { note: note.trim() } : {}) };

    void save(() => update((plan) => ({ ...plan, receivables: form.item ? plan.receivables.map((entry) => (entry.id === item.id ? item : entry)) : [...plan.receivables, item] })));
  };

  const submitReceive = async () => {
    if (form?.kind !== "receive" || busy) return;
    const { item } = form;
    const value = readAmount();
    if (value === null) return;
    setBusy(true);
    setError("");

    try {
      await addExpense(String(value), describeReceivable(item), "Client", "income");
    } catch (cause) {
      console.log("Receive payment error:", cause);
      setError("Could not record the payment. Please try again.");
      setBusy(false);
      return;
    }

    try {
      await update((plan) => ({ ...plan, receivables: receivePayment(plan.receivables, item.id, value) }));
      celebrate(value >= item.amount ? "goal" : "saved", value >= item.amount ? `${item.client} paid in full` : "Payment recorded");
    } catch (cause) {
      // The income is saved, so asking to retry would count it twice.
      console.log("Close receivable error:", cause);
      setNotice(`${formatMoney(value)} from ${item.client} was added to your income, but this list could not be updated. Edit it instead of recording the payment again.`);
    } finally {
      setForm(null);
      setBusy(false);
    }
  };

  const toggleReminders = async (enabled: boolean) => {
    setNotice("");
    try {
      if (enabled && !(await requestReminderPermission())) {
        setNotice("Allow notifications for this app in your phone's settings, then try again.");
        return;
      }
      await update((plan) => ({ ...plan, billReminders: enabled }));
    } catch (cause) {
      console.log("Reminder setting error:", cause);
      setNotice("Could not change reminders. Please try again.");
    }
  };

  const openedPayments = opened ? payments.filter((item) => getClientKey(getClientName(item.description)) === opened.key) : [];

  return (
    <>
      <Screen onBack={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)"))} right={loaded ? <IconButton icon="add" label="Add money owed to you" onPress={() => { setTab("owed"); open({ kind: "edit" }); }} /> : null} title="Clients">
        <Segmented onChange={setTab} options={TABS} value={tab} />
        {notice ? <Text accessibilityLiveRegion="polite" style={[styles.notice, { backgroundColor: theme.warningSoft, color: theme.text }]}>{notice}</Text> : null}

        {tab === "clients" ? (
          <View key="clients" style={styles.list}>
            <View style={styles.wrap}>{RANGES.map((item) => <Chip key={item.value} label={item.label} onPress={() => setRange(item.value)} selected={item.value === range} />)}</View>
            <Reveal>
              <Card>
                <Text style={[styles.meta, { color: theme.subText }]}>Received from {clients.length} client{clients.length === 1 ? "" : "s"}</Text>
                <MoneyText hidden={hidden} style={[styles.total, { color: theme.text }]} value={received} />
              </Card>
            </Reveal>
            {clients.length === 0 ? <EmptyState icon="people-outline" text="Income you add or approve is grouped here by who paid you." title="No payments in this period" /> : null}
            {clients.slice(0, 50).map((item, index) => (
              <Reveal key={item.key} index={index + 1}>
                <PressableScale accessibilityHint="Shows payments" onPress={() => setOpened(item)} scaleTo={0.98}>
                  <Card style={styles.card}>
                    <View style={styles.row}>
                      <View style={[styles.avatar, { backgroundColor: theme.primarySoft }]}><Text style={[styles.initial, { color: theme.primary }]}>{item.name[0].toUpperCase()}</Text></View>
                      <View style={styles.flex}>
                        <Text numberOfLines={1} style={[styles.name, { color: theme.text }]}>{item.name}</Text>
                        <Text style={[styles.meta, { color: theme.subText }]}>{item.payments} payment{item.payments === 1 ? "" : "s"} · {formatRelativeDay(new Date(item.lastPaidMs))}</Text>
                      </View>
                      <View style={styles.right}>
                        <Text style={[styles.strong, { color: theme.text }]}>{money(item.amount)}</Text>
                        <Text style={[styles.meta, { color: theme.subText }]}>{Math.round(item.share * 100)}%</Text>
                      </View>
                    </View>
                    <ProgressBar color={theme.primary} delay={Math.min(index, 8) * 60} height={6} label={`${item.name} share of income`} progress={item.share} trackColor={theme.elevated} />
                    {owedBy(item.key) > 0 ? <Text style={[styles.meta, { color: theme.warning, fontWeight: "700" }]}>Still owes {money(owedBy(item.key))}</Text> : null}
                  </Card>
                </PressableScale>
              </Reveal>
            ))}
          </View>
        ) : (
          <View key="owed" style={styles.list}>
            {owed.length === 0 ? (
              <EmptyState action={loaded ? "Add a payment" : undefined} icon="hourglass-outline" onPress={() => open({ kind: "edit" })} text="Note who has to pay you and when, so nothing is forgotten." title="Nobody owes you money" />
            ) : (
              <>
                <Reveal>
                  <Card style={styles.row}>
                    <View style={styles.flex}><Text style={[styles.meta, { color: theme.subText }]}>Owed to you</Text><MoneyText hidden={hidden} style={[styles.total, { color: theme.text }]} value={owedTotal} /></View>
                    {lateTotal > 0 ? <View style={styles.flex}><Text style={[styles.meta, { color: theme.subText }]}>Late</Text><MoneyText hidden={hidden} style={[styles.total, { color: theme.danger }]} value={lateTotal} /></View> : null}
                  </Card>
                </Reveal>
                {remindersSupported ? (
                  <Card style={styles.row}>
                    <IconTile color={theme.primary} icon="notifications" />
                    <View style={styles.flex}><Text style={[styles.name, { color: theme.text }]}>Remind me</Text><Text style={[styles.meta, { color: theme.subText }]}>For payments and bills, at 9 am</Text></View>
                    <Switch accessibilityLabel="Payment reminders" onValueChange={(value) => { void toggleReminders(value); }} trackColor={{ false: theme.border, true: theme.primary }} value={Boolean(planning.billReminders)} />
                  </Card>
                ) : null}
              </>
            )}
            {owed.map((item, index) => {
              const days = getDaysUntil(fromDateKey(item.dueDate));
              return (
                <Reveal key={item.id} index={index + 1}>
                  <Card style={styles.card}>
                    <PressableScale accessibilityHint="Edit" onPress={() => open({ kind: "edit", item })} scaleTo={0.98} style={styles.row}>
                      <IconTile color={days < 0 ? theme.danger : days <= 3 ? theme.warning : theme.primary} icon={days < 0 ? "alert" : "hourglass"} />
                      <View style={styles.flex}>
                        <Text numberOfLines={1} style={[styles.name, { color: theme.text }]}>{item.client}</Text>
                        <Text numberOfLines={1} style={[styles.meta, { color: days < 0 ? theme.danger : theme.subText }]}>{dueText(days)}{item.note ? ` · ${item.note}` : ""}</Text>
                      </View>
                      <Text style={[styles.strong, { color: theme.text }]}>{money(item.amount)}</Text>
                    </PressableScale>
                    <Button icon="checkmark" label="Record payment" onPress={() => open({ kind: "receive", item })} tone={days <= 0 ? "primary" : "soft"} />
                  </Card>
                </Reveal>
              );
            })}
          </View>
        )}
      </Screen>

      <Sheet onClose={() => setOpened(null)} title={opened?.name || ""} visible={Boolean(opened)}>
        <MoneyText hidden={hidden} style={[styles.total, { color: theme.primary }]} value={opened?.amount || 0} />
        <SectionHeader title="Payments" />
        {openedPayments.slice(0, 20).map((item) => (
          <View key={item.id} style={styles.payment}>
            <Text style={[styles.meta, styles.flex, { color: theme.subText }]}>{formatRelativeDay(toDate(item.createdAt))}</Text>
            <Text style={[styles.strong, { color: theme.text }]}>{money(Number(item.amount || 0))}</Text>
          </View>
        ))}
        {openedPayments.length > 20 ? <Text style={[styles.meta, { color: theme.subText }]}>Showing the latest 20 of {openedPayments.length}.</Text> : null}
        <Button disabled={!loaded} icon="add" label="Add money owed" onPress={() => { const name = opened?.name || ""; setOpened(null); setTab("owed"); open({ kind: "edit" }, name); }} tone="soft" />
      </Sheet>

      <Sheet onClose={() => { if (!busy) setForm(null); }} title={form?.kind === "receive" ? `Payment from ${form.item.client}` : form?.item ? "Edit payment" : "Money owed to you"} visible={Boolean(form)}>
        {form?.kind === "edit" ? <Field label="Client" maxLength={60} onChangeText={(text) => { setClient(text); setError(""); }} placeholder="Studio B" value={client} /> : null}
        <Field keyboardType="decimal-pad" label={form?.kind === "receive" ? "Amount received (₹)" : "Amount (₹)"} onChangeText={(text) => { setAmount(text.replace(/[^0-9.]/g, "")); setError(""); }} value={amount} />
        {form?.kind === "receive" ? <Text style={[styles.meta, { color: theme.subText }]}>This is added to your income today. If they paid part of it, the rest stays in the list.</Text> : (
          <>
            <DateField allowFuture label="Due date" onChange={setDue} value={due} />
            <Field label="Work or invoice number (optional)" maxLength={80} onChangeText={setNote} placeholder="Website, invoice 24" value={note} />
          </>
        )}
        {error ? <Text accessibilityLiveRegion="polite" style={{ color: theme.danger, fontSize: 14 }}>{error}</Text> : null}
        <Button label={form?.kind === "receive" ? "Add to income" : "Save"} loading={busy} onPress={() => { if (form?.kind === "receive") void submitReceive(); else submitEdit(); }} />
        {form?.kind === "edit" && form.item ? <Button disabled={busy} label="Remove" onPress={() => { const id = form.item?.id; void save(() => update((plan) => ({ ...plan, receivables: plan.receivables.filter((entry) => entry.id !== id) }))); }} tone="danger" /> : null}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  list: { gap: 12 },
  card: { gap: 14 },
  row: { alignItems: "center", flexDirection: "row", gap: 13 },
  right: { alignItems: "flex-end" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  avatar: { alignItems: "center", borderRadius: 15, height: 44, justifyContent: "center", width: 44 },
  initial: { fontSize: 18, fontWeight: "800" },
  name: { fontSize: 16, fontWeight: "800" },
  meta: { fontSize: 13, fontVariant: ["tabular-nums"], fontWeight: "600", lineHeight: 19 },
  strong: { fontSize: 16, fontVariant: ["tabular-nums"], fontWeight: "800" },
  total: { fontSize: 27, fontWeight: "800", letterSpacing: -0.7, marginTop: 3 },
  payment: { alignItems: "center", flexDirection: "row" },
  notice: { borderRadius: 16, fontSize: 14, fontWeight: "600", lineHeight: 21, overflow: "hidden", padding: 14 },
});
