import * as Haptics from "expo-haptics";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { useExpense } from "@/context/ExpenseContext";
import { usePendingTransactions } from "@/context/PendingTransactionContext";
import { useTheme } from "@/context/ThemeContext";
import BrandTile from "@/features/subscriptions/BrandTile";
import { getDueText } from "@/features/subscriptions/dueText";
import PaySheet from "@/features/subscriptions/PaySheet";
import SubscriptionForm, { type FormTarget } from "@/features/subscriptions/SubscriptionForm";
import type { Upcoming } from "@/features/subscriptions/usePayBill";
import TransactionDetails from "@/features/transactions/TransactionDetails";
import TransactionRow from "@/features/transactions/TransactionRow";
import type { ExpenseRecord } from "@/repositories/expenseRepository";
import { type Bill, getUpcoming, getYearlyCost } from "@/services/planning";
import { cancelBill, getChargeAfterCancel, getLastInstalment, getPaymentHistory, getPriceChange, restartBill } from "@/services/recurring";
import { addMoney } from "@/services/salaryMath";
import { useAmountVisibilityStore } from "@/store/useAmountVisibilityStore";
import { usePlanningStore } from "@/store/usePlanningStore";
import { BarChart, Button, Card, EmptyState, IconButton, type IconName, IconTile, ProgressBar, Reveal, Screen, SectionHeader, Sheet } from "@/ui";
import { formatDay, toDate } from "@/utils/dates";
import { formatMoney } from "@/utils/money";

const VISIBLE_ROWS = 24;
const KIND = { subscription: "Subscription", loan: "Loan", bill: "Bill" } as const;

export default function SubscriptionDetails() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme } = useTheme();
  const { expenses } = useExpense();
  const { hidden, toggle } = useAmountVisibilityStore();
  const { pendingTransactions } = usePendingTransactions();
  const { loaded, planning, update } = usePlanningStore();
  const [form, setForm] = useState<FormTarget | null>(null);
  const [selected, setSelected] = useState<{ item: ExpenseRecord; remove: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [paying, setPaying] = useState<Upcoming | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState("");
  const bill = planning.bills.find((item) => item.id === id);
  const history = useMemo(() => (bill ? getPaymentHistory(bill, expenses) : []), [bill, expenses]);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/planner"));
  const money = (value: number) => (hidden ? "₹ ••••" : formatMoney(value));

  if (!bill) {
    return (
      <Screen onBack={goBack} title="Details">
        {loaded ? <EmptyState action="See the full list" icon="repeat" onPress={() => router.replace("/planner")} text="It may have been removed." title="Not on your list" /> : null}
      </Screen>
    );
  }

  const [next] = getUpcoming([bill]);
  const total = bill.instalments || 0;
  const paid = bill.instalmentsPaid || 0;
  const paidSoFar = history.reduce((sum, item) => addMoney(sum, Number(item.amount || 0)), 0);
  const price = bill.kind === "loan" ? null : getPriceChange(history);
  const last = getLastInstalment(bill);
  const bars = history.slice(0, 6).reverse().map((item, index, shown) => ({
    key: item.id,
    label: toDate(item.createdAt)?.toLocaleDateString("en-IN", { month: "short" }) || "",
    value: Number(item.amount || 0),
    highlighted: index === shown.length - 1,
  }));
  const facts: { label: string; value: string }[] = [
    { label: "Paid so far", value: money(paidSoFar) },
    { label: history.length === 1 ? "Payment" : "Payments", value: String(history.length) },
    ...(next && bill.kind !== "loan" ? [{ label: "In a year", value: money(getYearlyCost([bill])) }] : []),
    ...(last ? [{ label: "Last EMI", value: last.toLocaleDateString("en-IN", { month: "short", year: "numeric" }) }] : []),
  ];

  const change = async (edit: (item: Bill) => Bill) => {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      await update((plan) => ({ ...plan, bills: plan.bills.map((item) => (item.id === bill.id ? edit(item) : item)) }));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setConfirming(false);
    } catch (cause) {
      console.log("Cancel error:", cause);
      setConfirming(false);
      setNotice("Could not save. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const charge = getChargeAfterCancel(bill, [...pendingTransactions, ...expenses]);

  const note = (icon: IconName, color: string, title: string, text: string) => (
    <Card style={styles.row}>
      <IconTile color={color} icon={icon} />
      <View style={styles.flex}>
        <Text style={[styles.name, { color: theme.text }]}>{title}</Text>
        <Text style={[styles.label, { color: theme.subText }]}>{text}</Text>
      </View>
    </Card>
  );

  return (
    <>
      <Screen
        eyebrow={KIND[bill.kind || "bill"]}
        onBack={goBack}
        right={<View style={styles.actions}><IconButton icon={hidden ? "eye-outline" : "eye-off-outline"} label={hidden ? "Show amounts" : "Hide amounts"} onPress={toggle} /><IconButton icon="create-outline" label={`Edit ${bill.name}`} onPress={() => setForm({ bill, kind: bill.kind || "bill" })} /></View>}
        title={bill.name}
      >
        <Reveal>
          <Card style={styles.card}>
            <View style={styles.row}>
              <BrandTile kind={bill.kind} name={bill.name} size={56} />
              <View style={styles.flex}>
                <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.amount, { color: theme.text }]}>{money(bill.amount)}</Text>
                <Text style={[styles.label, { color: theme.subText }]}>{bill.dueMonth ? "Every year" : "Every month"}</Text>
              </View>
            </View>
            {next ? (
              <View style={[styles.line, { borderTopColor: theme.border }]}>
                <Text style={[styles.label, { color: theme.subText }]}>Next payment</Text>
                <Text style={[styles.value, { color: next.days < 0 ? theme.danger : next.days <= 3 ? theme.warning : theme.text }]}>{formatDay(next.due)} · {getDueText(next.days)}</Text>
              </View>
            ) : bill.cancelledAt ? (
              <Text style={[styles.value, { color: theme.subText }]}>Cancelled on {formatDay(new Date(bill.cancelledAt))}</Text>
            ) : <Text style={[styles.value, { color: theme.primary }]}>All {total} EMIs paid</Text>}
            {bill.cancelledAt ? <Button icon="refresh" label="Restart" loading={busy} onPress={() => { void change((item) => restartBill(item)); }} tone="soft" /> : null}
            {next && bill.party ? <Text style={[styles.label, { color: theme.subText }]}>Marks itself as paid when you approve its bank message.</Text> : null}
            {next ? <Button icon="checkmark" label="I paid this" onPress={() => setPaying(next)} tone={next.days < 0 ? "primary" : "soft"} /> : null}
          </Card>
        </Reveal>

        {notice ? <Reveal><Text accessibilityLiveRegion="polite" style={[styles.notice, { backgroundColor: theme.warningSoft, color: theme.text }]}>{notice}</Text></Reveal> : null}

        {charge ? <Reveal>{note("alert-circle", theme.danger, "Charged after you cancelled", hidden ? "Show amounts to see it." : `${formatMoney(Number(charge.amount || 0))} was debited. Check with ${bill.name} or your bank.`)}</Reveal> : null}

        {price ? (
          <Reveal index={1}>
            {note(price.now > price.before ? "trending-up" : "trending-down", price.now > price.before ? theme.danger : theme.primary, price.now > price.before ? "Price went up" : "Price went down", hidden ? "Show amounts to see the change." : `${formatMoney(price.before)} → ${formatMoney(price.now)}`)}
          </Reveal>
        ) : null}

        {total ? (
          <Reveal index={1}>
            <Card style={styles.card}>
              <View style={styles.between}>
                <Text style={[styles.name, { color: theme.text }]}>{paid} of {total} EMIs paid</Text>
                <Text style={[styles.name, { color: theme.text }]}>{Math.floor((paid / total) * 100)}%</Text>
              </View>
              <ProgressBar color={theme.primary} label={`${paid} of ${total} EMIs paid`} progress={paid / total} trackColor={theme.elevated} />
              {next ? (
                <View style={styles.between}>
                  <Text style={[styles.label, { color: theme.subText }]}>{total - paid} EMI{total - paid === 1 ? "" : "s"} left</Text>
                  <Text style={[styles.label, { color: theme.subText }]}>{money((total - paid) * bill.amount)} left to pay</Text>
                </View>
              ) : null}
            </Card>
          </Reveal>
        ) : bill.kind === "loan" ? (
          <Reveal index={1}><Button icon="add" label="Add number of EMIs" onPress={() => setForm({ bill, kind: "loan" })} tone="soft" /></Reveal>
        ) : null}

        <Reveal index={2}>
          <Card style={styles.facts}>
            {facts.map((fact, index) => (
              <View key={fact.label} style={[styles.fact, index > 0 && { borderLeftColor: theme.border, borderLeftWidth: 1, paddingLeft: 12 }]}>
                <Text numberOfLines={1} style={[styles.label, { color: theme.subText }]}>{fact.label}</Text>
                <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.value, { color: theme.text }]}>{fact.value}</Text>
              </View>
            ))}
          </Card>
        </Reveal>

        {bars.length > 1 ? <Reveal index={3}><SectionHeader title="Recent payments" /><Card><BarChart bars={bars} hidden={hidden} /></Card></Reveal> : null}

        <Reveal index={4}>
          <SectionHeader title="Payment history" />
          <Card style={styles.list}>
            {history.length === 0 ? <EmptyState icon="receipt-outline" text="Payments saved in this app with the same name will show here." title="No payments yet" /> : null}
            {history.slice(0, VISIBLE_ROWS).map((item) => <TransactionRow key={item.id} hidden={hidden} item={item} onDelete={(target) => setSelected({ item: target, remove: true })} onPress={(target) => setSelected({ item: target, remove: false })} title={bill.name} />)}
            {history.length > VISIBLE_ROWS ? <Text style={[styles.label, { color: theme.subText, paddingVertical: 12, textAlign: "center" }]}>Showing the latest {VISIBLE_ROWS} of {history.length}</Text> : null}
          </Card>
        </Reveal>

        {next && bill.kind !== "loan" ? <Reveal index={5}><Button disabled={busy} label="I cancelled this" onPress={() => setConfirming(true)} tone="danger" /></Reveal> : null}
      </Screen>
      <Sheet onClose={() => { if (!busy) setConfirming(false); }} title={`Cancelled ${bill.name}?`} visible={confirming}>
        <Text style={[styles.info, { color: theme.subText }]}>This only updates your list here. To stop the payment itself, cancel it with {bill.name} or stop the autopay in your bank or UPI app.</Text>
        <Text style={[styles.info, { color: theme.subText }]}>Old payments stay in your history. If you are charged again, we’ll warn you here.</Text>
        <Button label="Yes, I cancelled it" loading={busy} onPress={() => { void change((item) => cancelBill(item)); }} tone="danger" />
        <Button disabled={busy} label="Keep it" onPress={() => setConfirming(false)} tone="soft" />
      </Sheet>
      <PaySheet item={paying} onClose={() => setPaying(null)} />
      <SubscriptionForm onClose={() => setForm(null)} onRemoved={goBack} target={form} />
      <TransactionDetails item={selected?.item ?? null} onClose={() => setSelected(null)} startDeleting={selected?.remove} />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  actions: { flexDirection: "row", gap: 10 },
  card: { gap: 15 },
  row: { alignItems: "center", flexDirection: "row", gap: 14 },
  between: { flexDirection: "row", gap: 12, justifyContent: "space-between" },
  line: { alignItems: "center", borderTopWidth: 1, flexDirection: "row", flexWrap: "wrap", gap: 6, justifyContent: "space-between", paddingTop: 15 },
  amount: { fontSize: 32, fontVariant: ["tabular-nums"], fontWeight: "800", letterSpacing: -1 },
  name: { fontSize: 16, fontVariant: ["tabular-nums"], fontWeight: "800" },
  label: { fontSize: 13, fontVariant: ["tabular-nums"], fontWeight: "600", lineHeight: 19 },
  value: { fontSize: 15, fontVariant: ["tabular-nums"], fontWeight: "800" },
  facts: { flexDirection: "row", gap: 12 },
  fact: { flex: 1, gap: 4, minWidth: 0 },
  list: { paddingVertical: 8 },
  info: { fontSize: 14, lineHeight: 21 },
  notice: { borderRadius: 16, fontSize: 14, fontWeight: "600", lineHeight: 21, overflow: "hidden", padding: 14 },
});
