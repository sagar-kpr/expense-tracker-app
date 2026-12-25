import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, Switch, Text, View } from "react-native";

import { useAuth } from "@/context/AuthContext";
import { useExpense } from "@/context/ExpenseContext";
import { usePendingTransactions } from "@/context/PendingTransactionContext";
import { useTheme } from "@/context/ThemeContext";
import BrandTile from "@/features/subscriptions/BrandTile";
import { getDueText } from "@/features/subscriptions/dueText";
import PaySheet from "@/features/subscriptions/PaySheet";
import SubscriptionForm, { type FormTarget } from "@/features/subscriptions/SubscriptionForm";
import UpcomingCards, { getNextCards } from "@/features/subscriptions/UpcomingCards";
import type { Upcoming } from "@/features/subscriptions/usePayBill";
import { createId } from "@/repositories/shared";
import { remindersSupported, requestReminderPermission } from "@/services/billReminders";
import { type Bill, createBill, getMonthKey, getMonthlyCost, getUpcoming, isFinished } from "@/services/planning";
import { changeCategories } from "@/services/recategorize";
import { cancelBill, findRecurring, getCategoryMoves, getChargeAfterCancel, getPartyLabel, mayBeCancelled, type RecurringSuggestion } from "@/services/recurring";
import { useAmountVisibilityStore } from "@/store/useAmountVisibilityStore";
import { useCelebration } from "@/store/useCelebration";
import { usePlanningStore } from "@/store/usePlanningStore";
import { AnimatedMoney, Button, Card, EmptyState, HeroCard, IconButton, IconTile, PressableScale, ProgressBar, Reveal, Screen, SectionHeader } from "@/ui";
import { formatDay } from "@/utils/dates";
import { formatMoney } from "@/utils/money";

const HERO_TEXT = "#FFFFFF";
const HERO_MUTED = "rgba(255,255,255,0.74)";
const SOON_DAYS = 3;
const VISIBLE_SUGGESTIONS = 3;

export default function SubscriptionsScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const { expenses } = useExpense();
  const { hidden, toggle } = useAmountVisibilityStore();
  const { user } = useAuth();
  const celebrate = useCelebration((state) => state.show);
  const { pendingTransactions } = usePendingTransactions();
  const { planning, loaded, update } = usePlanningStore();
  const [paying, setPaying] = useState<Upcoming | null>(null);
  const [form, setForm] = useState<FormTarget | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const money = (value: number) => (hidden ? "₹ ••••" : formatMoney(value));

  const suggestions = useMemo(() => (loaded ? findRecurring(expenses, planning) : []), [expenses, loaded, planning]);
  const moves = useMemo(() => (loaded ? getCategoryMoves(planning, expenses) : []), [expenses, loaded, planning]);
  const moveCount = moves.reduce((sum, move) => sum + move.ids.length, 0);
  const upcoming = getUpcoming(planning.bills);
  const nextCards = getNextCards(upcoming);
  const finished = planning.bills.filter((bill) => isFinished(bill) && !bill.cancelledAt);
  const cancelled = planning.bills.filter((bill) => bill.cancelledAt);
  const charged = cancelled.flatMap((bill) => {
    const payment = getChargeAfterCancel(bill, [...pendingTransactions, ...expenses]);
    return payment ? [{ bill, amount: Number(payment.amount || 0) }] : [];
  });
  const late = upcoming.filter(({ bill }) => mayBeCancelled(bill));
  const groups = [
    { key: "subscription", title: "Subscriptions", items: upcoming.filter(({ bill }) => bill.kind === "subscription") },
    { key: "loan", title: "Loans", items: upcoming.filter(({ bill }) => bill.kind === "loan") },
    { key: "bill", title: "Other bills", items: upcoming.filter(({ bill }) => !bill.kind) },
  ] as const;
  const costOf = (items: readonly Upcoming[]) => getMonthlyCost(items.map(({ bill }) => bill));

  const attempt = async (id: string, task: () => Promise<void>, failure: string) => {
    if (busy) return;
    setBusy(id);
    setNotice("");
    try {
      await task();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (cause) {
      console.log("Subscriptions error:", cause);
      setNotice(failure);
    } finally {
      setBusy(null);
    }
  };

  const accept = (item: RecurringSuggestion, kind: "subscription" | "loan") =>
    attempt(item.key, () => update((plan) => ({ ...plan, bills: [...plan.bills, createBill({ id: createId(), name: getPartyLabel(item.name), party: item.name, amount: item.amount, category: "Bills", dueDay: item.dueDay, kind })] })), "Could not add it. Please try again.");
  const refuse = (item: RecurringSuggestion) =>
    attempt(item.key, () => update((plan) => ({ ...plan, notRecurring: [...(plan.notRecurring || []), item.key] })), "Could not save. Please try again.");

  const change = (id: string, edit: (bill: Bill) => Bill) =>
    attempt(id, () => update((plan) => ({ ...plan, bills: plan.bills.map((item) => (item.id === id ? edit(item) : item)) })), "Could not save. Please try again.");

  const moveOld = () =>
    attempt("move", async () => {
      if (!user?.uid) return;
      const count = await changeCategories(user.uid, new Map(moves.flatMap(({ category, ids }) => ids.map((id) => [id, category] as const))));
      celebrate("saved", `${count} payment${count === 1 ? "" : "s"} moved`);
    }, "Could not move them. Please try again.");
  const keepOld = () =>
    attempt("move", () => update((plan) => ({ ...plan, keptCategories: [...(plan.keptCategories || []), ...moves.map(({ bill }) => bill.id)] })), "Could not save. Please try again.");

  const toggleReminders = (enabled: boolean) =>
    attempt("reminders", async () => {
      if (enabled && !(await requestReminderPermission())) {
        setNotice("Allow notifications for this app in your phone's settings, then try again.");
        return;
      }
      await update((plan) => ({ ...plan, billReminders: enabled }));
    }, "Could not change reminders. Please try again.");

  const openDetails = (bill: Bill) => router.push({ pathname: "/subscription", params: { id: bill.id } });
  const dueColor = (days: number) => (days < 0 ? theme.danger : days <= SOON_DAYS ? theme.warning : theme.subText);

  return (
    <>
      <Screen
        eyebrow="Repeat payments"
        onBack={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)"))}
        right={<View style={styles.actions}>{upcoming.length === 0 ? <IconButton icon={hidden ? "eye-outline" : "eye-off-outline"} label={hidden ? "Show amounts" : "Hide amounts"} onPress={toggle} /> : null}{loaded ? <IconButton icon="add" label="Add subscription or loan" onPress={() => setForm({ kind: "subscription" })} /> : null}</View>}
        title="Subs & loans"
      >
        {upcoming.length > 0 ? (
          <Reveal>
            <HeroCard>
              <View style={styles.heroTop}>
                <Text style={styles.heroLabel}>Every month</Text>
                <PressableScale accessibilityLabel={hidden ? "Show amounts" : "Hide amounts"} hitSlop={12} onPress={toggle} scaleTo={0.88} style={styles.eye}>
                  <Ionicons color={HERO_TEXT} name={hidden ? "eye-outline" : "eye-off-outline"} size={19} />
                </PressableScale>
              </View>
              <AnimatedMoney hidden={hidden} style={styles.heroTotal} value={getMonthlyCost(planning.bills)} />
              <View style={styles.heroStats}>
                {groups.filter((group) => group.key !== "bill" || group.items.length > 0).map((group) => (
                  <View key={group.key} style={styles.heroStat}>
                    <Text numberOfLines={1} style={styles.heroMeta}>{group.items.length} {group.key === "subscription" ? (group.items.length === 1 ? "sub" : "subs") : group.key === "loan" ? (group.items.length === 1 ? "loan" : "loans") : group.items.length === 1 ? "bill" : "bills"}</Text>
                    <Text adjustsFontSizeToFit numberOfLines={1} style={styles.heroValue}>{money(costOf(group.items))}</Text>
                  </View>
                ))}
              </View>
            </HeroCard>
          </Reveal>
        ) : null}

        {notice ? <Reveal><Text accessibilityLiveRegion="polite" style={[styles.notice, { backgroundColor: theme.warningSoft, color: theme.text }]}>{notice}</Text></Reveal> : null}

        {charged.map(({ bill, amount }) => (
          <Reveal key={`charged-${bill.id}`}>
            <PressableScale accessibilityHint="Opens details" onPress={() => openDetails(bill)} scaleTo={0.98} style={[styles.alert, { backgroundColor: theme.dangerSoft }]}>
              <IconTile color={theme.danger} icon="alert-circle" />
              <View style={styles.flex}>
                <Text style={[styles.name, { color: theme.text }]}>{bill.name} charged you again</Text>
                <Text style={[styles.meta, { color: theme.text }]}>{money(amount)} was debited after you cancelled</Text>
              </View>
            </PressableScale>
          </Reveal>
        ))}

        {late.map(({ bill, due }) => (
          <Reveal key={`late-${bill.id}`}>
            <Card style={styles.card}>
              <View style={styles.row}>
                <BrandTile kind={bill.kind} name={bill.name} />
                <View style={styles.flex}>
                  <Text style={[styles.name, { color: theme.text }]}>Did you cancel {bill.name}?</Text>
                  <Text style={[styles.meta, { color: theme.subText }]}>No payment seen since {formatDay(due)}</Text>
                </View>
              </View>
              <View style={styles.choices}>
                <Button disabled={Boolean(busy)} label="Yes, cancelled" onPress={() => { void change(bill.id, (item) => cancelBill(item)); }} style={styles.choice} tone="soft" />
                <Button disabled={Boolean(busy)} label="Still active" onPress={() => { void change(bill.id, (item) => ({ ...item, stillActive: getMonthKey(due) })); }} style={styles.choice} />
              </View>
            </Card>
          </Reveal>
        ))}

        {nextCards.some(({ bill }) => bill.kind) ? (
          <Reveal index={1}>
            <SectionHeader title="Coming up next" />
            <UpcomingCards hidden={hidden} items={nextCards} />
          </Reveal>
        ) : null}

        {suggestions.length > 0 ? (
          <Reveal index={2}>
            <SectionHeader title="We found these" />
            <View style={styles.list}>
              {suggestions.slice(0, VISIBLE_SUGGESTIONS).map((item) => (
                <Reveal key={item.key}>
                  <Card style={styles.card}>
                    <View style={styles.row}>
                      <BrandTile kind={item.kind} name={item.name} />
                      <View style={styles.flex}>
                        <Text numberOfLines={1} style={[styles.name, { color: theme.text }]}>{getPartyLabel(item.name)}</Text>
                        <Text style={[styles.meta, { color: theme.subText }]}>Last paid {formatDay(item.lastPaid)}</Text>
                      </View>
                      <Text style={[styles.amount, { color: theme.text }]}>{money(item.amount)}</Text>
                    </View>
                    <Text style={[styles.question, { color: theme.text }]}>What is this?</Text>
                    <View style={styles.choices}>
                      {(["subscription", "loan"] as const).map((kind) => (
                        <Button key={kind} disabled={Boolean(busy)} label={kind === "loan" ? "Loan" : "Subscription"} onPress={() => { void accept(item, kind); }} style={kind === "loan" ? styles.choice : styles.wideChoice} tone={item.kind === kind ? "primary" : "soft"} />
                      ))}
                      <Button disabled={Boolean(busy)} label="No" onPress={() => { void refuse(item); }} style={styles.choice} tone="soft" />
                    </View>
                  </Card>
                </Reveal>
              ))}
              {suggestions.length > VISIBLE_SUGGESTIONS ? <Text style={[styles.meta, { color: theme.subText, textAlign: "center" }]}>{suggestions.length - VISIBLE_SUGGESTIONS} more after these</Text> : null}
            </View>
          </Reveal>
        ) : null}

        {moveCount > 0 ? (
          <Reveal index={2}>
            <Card style={styles.card}>
              <View style={styles.row}>
                <IconTile color={theme.primary} icon="pie-chart" />
                <View style={styles.flex}>
                  <Text style={[styles.name, { color: theme.text }]}>Move {moveCount} old payment{moveCount === 1 ? "" : "s"}?</Text>
                  <Text style={[styles.meta, { color: theme.subText }]}>They are in “Other” or “Bills”. Only the category changes, not the amounts.</Text>
                </View>
              </View>
              <Text style={[styles.meta, { color: theme.text }]}>{moves.map(({ bill, category, ids }) => `${bill.name} (${ids.length}) → ${category}`).join("\n")}</Text>
              <View style={styles.choices}>
                <Button disabled={Boolean(busy)} label="Not now" onPress={() => { void keepOld(); }} style={styles.choice} tone="soft" />
                <Button disabled={Boolean(busy)} label="Move them" loading={busy === "move"} onPress={() => { void moveOld(); }} style={styles.choice} />
              </View>
            </Card>
          </Reveal>
        ) : null}

        {loaded && planning.bills.length === 0 && suggestions.length === 0 ? (
          <Reveal index={1}>
            <EmptyState action="Add one" icon="repeat" onPress={() => setForm({ kind: "subscription" })} text="Add Netflix, a home loan or any payment that repeats, and see what's due next." title="Nothing added yet" />
          </Reveal>
        ) : null}

        {groups.filter((group) => group.items.length > 0).map((group, index) => (
          <Reveal key={group.key} index={index + 3}>
            <View style={styles.heading}>
              <Text accessibilityRole="header" style={[styles.sectionTitle, { color: theme.text }]}>{group.title}</Text>
              <Text style={[styles.meta, { color: theme.subText }]}>{money(costOf(group.items))} a month</Text>
            </View>
            <Card style={styles.group}>
              {group.items.map((item, position) => {
                const { bill, days, due } = item;
                const total = bill.instalments || 0;
                const paid = bill.instalmentsPaid || 0;
                return (
                  <View key={bill.id} style={[styles.item, position > 0 && { borderTopColor: theme.border, borderTopWidth: 1 }]}>
                    <PressableScale accessibilityHint="Opens details" onPress={() => openDetails(bill)} scaleTo={0.98} style={styles.row}>
                      <BrandTile kind={bill.kind} name={bill.name} />
                      <View style={styles.flex}>
                        <Text numberOfLines={1} style={[styles.name, { color: theme.text }]}>{bill.name}</Text>
                        <Text style={[styles.meta, { color: dueColor(days) }]}>{getDueText(days)} · {formatDay(due)}</Text>
                      </View>
                      <View style={styles.right}>
                        <Text style={[styles.amount, { color: theme.text }]}>{money(bill.amount)}</Text>
                        {bill.dueMonth ? <Text style={[styles.small, { color: theme.subText }]}>a year</Text> : null}
                      </View>
                    </PressableScale>
                    {total ? (
                      <View style={{ gap: 8 }}>
                        <ProgressBar color={theme.primary} height={7} label={`${bill.name}: ${paid} of ${total} EMIs paid`} progress={paid / total} trackColor={theme.elevated} />
                        <View style={styles.between}>
                          <Text style={[styles.small, { color: theme.subText }]}>{paid} of {total} paid</Text>
                          <Text style={[styles.small, { color: theme.subText }]}>{money((total - paid) * bill.amount)} left to pay</Text>
                        </View>
                      </View>
                    ) : null}
                    {(bill.party ? days < 0 : days <= 0) ? <Button icon="checkmark" label="I paid this" onPress={() => setPaying(item)} tone="soft" /> : null}
                    {bill.party && days >= 0 && days <= SOON_DAYS ? <Text style={[styles.small, { color: theme.subText }]}>Marks itself as paid when you approve its bank message</Text> : null}
                  </View>
                );
              })}
            </Card>
          </Reveal>
        ))}

        {finished.length > 0 ? (
          <Reveal index={6}>
            <SectionHeader title="Finished loans" />
            <Card style={styles.group}>
              {finished.map((bill) => (
                <PressableScale key={bill.id} accessibilityHint="Opens details" onPress={() => openDetails(bill)} scaleTo={0.98} style={[styles.row, styles.item]}>
                  <IconTile color={theme.primary} icon="checkmark-circle" size={46} />
                  <View style={styles.flex}>
                    <Text numberOfLines={1} style={[styles.name, { color: theme.text }]}>{bill.name}</Text>
                    <Text style={[styles.meta, { color: theme.subText }]}>All {bill.instalments} EMIs paid</Text>
                  </View>
                </PressableScale>
              ))}
            </Card>
          </Reveal>
        ) : null}

        {cancelled.length > 0 ? (
          <Reveal index={6}>
            <SectionHeader title="Cancelled" />
            <Card style={styles.group}>
              {cancelled.map((bill) => (
                <PressableScale key={bill.id} accessibilityHint="Opens details" onPress={() => openDetails(bill)} scaleTo={0.98} style={[styles.row, styles.item, { opacity: 0.75 }]}>
                  <BrandTile kind={bill.kind} name={bill.name} />
                  <View style={styles.flex}>
                    <Text numberOfLines={1} style={[styles.name, { color: theme.text }]}>{bill.name}</Text>
                    <Text style={[styles.meta, { color: theme.subText }]}>Cancelled on {formatDay(new Date(bill.cancelledAt!))}</Text>
                  </View>
                </PressableScale>
              ))}
            </Card>
          </Reveal>
        ) : null}

        {loaded && upcoming.some(({ bill }) => bill.kind) ? (
          <Reveal index={6}>
            <Card style={styles.row}>
              <IconTile color={theme.primary} icon="flash" />
              <View style={styles.flex}>
                <Text style={[styles.name, { color: theme.text }]}>Auto-approve</Text>
                <Text style={[styles.meta, { color: theme.subText }]}>When the bank message has the same name and amount, near the due date</Text>
              </View>
              <Switch accessibilityLabel="Auto-approve expected payments" disabled={Boolean(busy)} onValueChange={(value) => { void attempt("auto", () => update((plan) => ({ ...plan, autoApprove: value })), "Could not change auto-approve. Please try again."); }} trackColor={{ false: theme.border, true: theme.primary }} value={Boolean(planning.autoApprove)} />
            </Card>
          </Reveal>
        ) : null}

        {remindersSupported && loaded && planning.bills.length > 0 ? (
          <Reveal index={6}>
            <Card style={styles.row}>
              <IconTile color={theme.primary} icon="notifications" />
              <View style={styles.flex}>
                <Text style={[styles.name, { color: theme.text }]}>Remind me</Text>
                <Text style={[styles.meta, { color: theme.subText }]}>At 9 am, the day before and the day it’s due</Text>
              </View>
              <Switch accessibilityLabel="Payment reminders" onValueChange={(value) => { void toggleReminders(value); }} trackColor={{ false: theme.border, true: theme.primary }} value={Boolean(planning.billReminders)} />
            </Card>
          </Reveal>
        ) : null}
      </Screen>
      <PaySheet item={paying} onClose={() => setPaying(null)} />
      <SubscriptionForm onClose={() => setForm(null)} target={form} />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  actions: { flexDirection: "row", gap: 10 },
  heroTop: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  eye: { alignItems: "center", backgroundColor: "rgba(255,255,255,0.12)", borderRadius: 14, height: 40, justifyContent: "center", width: 40 },
  heroLabel: { color: HERO_MUTED, fontSize: 15, fontWeight: "600" },
  heroTotal: { color: HERO_TEXT, fontSize: 42, fontWeight: "800", letterSpacing: -1.5, marginTop: 4 },
  heroStats: { flexDirection: "row", gap: 10, marginTop: 18 },
  heroStat: { backgroundColor: "rgba(255,255,255,0.09)", borderRadius: 16, flex: 1, gap: 3, minWidth: 0, padding: 12 },
  heroMeta: { color: HERO_MUTED, fontSize: 13, fontWeight: "600" },
  heroValue: { color: HERO_TEXT, fontSize: 16, fontVariant: ["tabular-nums"], fontWeight: "800" },
  notice: { borderRadius: 16, fontSize: 14, fontWeight: "600", lineHeight: 21, overflow: "hidden", padding: 14 },
  list: { gap: 12 },
  card: { gap: 14 },
  alert: { alignItems: "center", borderRadius: 24, flexDirection: "row", gap: 13, padding: 16 },
  row: { alignItems: "center", flexDirection: "row", gap: 13 },
  between: { flexDirection: "row", gap: 12, justifyContent: "space-between" },
  heading: { alignItems: "baseline", flexDirection: "row", justifyContent: "space-between", marginBottom: 12 },
  sectionTitle: { fontSize: 19, fontWeight: "800", letterSpacing: -0.3 },
  group: { paddingVertical: 4 },
  item: { gap: 13, paddingVertical: 14 },
  right: { alignItems: "flex-end" },
  name: { fontSize: 16, fontWeight: "800" },
  meta: { fontSize: 13, fontVariant: ["tabular-nums"], fontWeight: "600", lineHeight: 19, marginTop: 1 },
  small: { fontSize: 12, fontVariant: ["tabular-nums"], fontWeight: "600" },
  amount: { fontSize: 16, fontVariant: ["tabular-nums"], fontWeight: "800" },
  question: { fontSize: 14, fontWeight: "700" },
  choices: { flexDirection: "row", gap: 8 },
  choice: { flex: 1, minHeight: 46, paddingHorizontal: 6 },
  wideChoice: { flex: 1.7, minHeight: 46, paddingHorizontal: 6 },
});
