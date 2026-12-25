import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import AppUpdateCard from "@/components/AppUpdateCard";
import MoneyText from "@/components/MoneyText";
import { useAuth } from "@/context/AuthContext";
import { useExpense } from "@/context/ExpenseContext";
import { usePendingTransactions } from "@/context/PendingTransactionContext";
import { useTheme } from "@/context/ThemeContext";
import SalaryCheckIn from "@/features/home/SalaryCheckIn";
import UpcomingCards, { getNextCards } from "@/features/subscriptions/UpcomingCards";
import TransactionDetails from "@/features/transactions/TransactionDetails";
import TransactionRow from "@/features/transactions/TransactionRow";
import { useFinance } from "@/features/useFinance";
import type { ExpenseRecord } from "@/repositories/expenseRepository";
import { fromDateKey } from "@/services/business";
import { formatPercent, getDailyBudget } from "@/services/financialMetrics";
import { forecastSpending, getDaysUntil, getMonthlyCost, getUpcoming } from "@/services/planning";
import { findRecurring } from "@/services/recurring";
import { addMoney } from "@/services/salaryMath";
import { useAmountVisibilityStore } from "@/store/useAmountVisibilityStore";
import { usePlanningStore } from "@/store/usePlanningStore";
import { useTransactionSheet } from "@/store/useTransactionSheet";
import { AnimatedMoney, Card, EmptyState, HeroCard, IconButton, type IconName, IconTile, PressableScale, ProgressBar, Reveal, Screen, SectionHeader, ShrinkOnScroll } from "@/ui";
import { formatMoney } from "@/utils/money";

const HERO_TEXT = "#FFFFFF";
const HERO_MUTED = "rgba(255,255,255,0.74)";

export default function HomeScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const { userData } = useAuth();
  const { pendingCount } = usePendingTransactions();
  const { hidden, toggle } = useAmountVisibilityStore();
  const { loaded: planningLoaded, planning } = usePlanningStore();
  const { expenses } = useExpense();
  const openSheet = useTransactionSheet((state) => state.open);
  const [selected, setSelected] = useState<{ item: ExpenseRecord; remove: boolean } | null>(null);
  const finance = useFinance();
  const { isSalary, spendingLimit, expense, income, remaining, daysLeft, categories, items, period, usagePercent } = finance;

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = userData?.name?.trim().split(" ")[0];
  const overspent = remaining < 0;
  const daily = getDailyBudget(remaining, daysLeft);
  const forecast = forecastSpending(expense, period.start, period.end);
  const latePayments = isSalary ? [] : planning.receivables.filter((item) => getDaysUntil(fromDateKey(item.dueDate)) <= 0);
  const owedTotal = planning.receivables.reduce((sum, item) => addMoney(sum, item.amount), 0);
  const upcoming = getUpcoming(planning.bills);
  const nextBill = upcoming[0];
  const nextCards = getNextCards(upcoming);
  const found = useMemo(() => (planningLoaded ? findRecurring(expenses, planning).length : 0), [expenses, planning, planningLoaded]);

  const insights: { key: string; icon: IconName; color: string; title: string; text: string; onPress: () => void }[] = [];
  const mask = (text: string) => (hidden ? "Show amounts to see the details." : text);

  if (pendingCount > 0) {
    insights.push({ key: "pending", icon: "mail-unread", color: theme.warning, title: `${pendingCount} to review`, text: "Detected transactions are waiting.", onPress: () => router.push("/pending-transactions") });
  }
  if (latePayments.length > 0) {
    insights.push({ key: "owed", icon: "hourglass", color: theme.danger, title: latePayments.length === 1 ? `${latePayments[0].client} should have paid` : `${latePayments.length} payments are due`, text: mask(`${formatMoney(latePayments.reduce((sum, item) => addMoney(sum, item.amount), 0))} to collect`), onPress: () => router.push({ pathname: "/clients", params: { tab: "owed" } }) });
  }
  if (forecast) {
    // Without any income history there is nothing fair to compare with.
    const known = spendingLimit > 0;
    const over = known && forecast.projected > spendingLimit;
    insights.push({ key: "forecast", icon: "trending-up", color: over ? theme.danger : theme.primary, title: over ? "Spending is running high" : known ? "On track" : "Spending forecast", text: mask(`At this pace you'll spend about ${formatMoney(forecast.projected)}.`), onPress: () => router.push("/analytics") });
  }
  // Later ones already show in the card below.
  if (nextBill && nextBill.days <= 0) {
    insights.push({ key: "bill", icon: "receipt", color: nextBill.days < 0 ? theme.danger : theme.primary, title: nextBill.bill.name, text: nextBill.days < 0 ? `Overdue by ${-nextBill.days} day${nextBill.days === -1 ? "" : "s"}` : "Due today", onPress: () => router.push("/planner") });
  }

  const facts = isSalary
    ? [["Salary", finance.baseSalary], ["Carried over", finance.carryForward], ["Extra funds", finance.extraFunds]] as const
    : [["Income", income], ["Avg. sale", finance.averageIncome], ["Avg. spent", finance.averageExpense]] as const;

  return (
    <>
      <Screen
        compactBar={
          <View style={styles.compact}>
            <Text style={[styles.compactLabel, { color: theme.subText }]}>{isSalary ? "Left to spend" : "Profit this month"}</Text>
            <Text numberOfLines={1} style={[styles.compactValue, { color: overspent ? theme.danger : theme.text }]}>{hidden ? "₹ ••••••" : formatMoney(remaining)}</Text>
          </View>
        }
        eyebrow={greeting}
        right={<IconButton badge={pendingCount} icon="notifications-outline" label={pendingCount ? `Review ${pendingCount} pending transactions` : "Pending transactions"} onPress={() => router.push("/pending-transactions")} />}
        title={firstName || "Welcome"}
      >
        <AppUpdateCard />

        <Reveal>
          <ShrinkOnScroll>
          <HeroCard>
            <View style={styles.heroTop}>
              <Text style={styles.heroLabel}>{isSalary ? "Left to spend" : "Profit this month"}</Text>
              <PressableScale accessibilityLabel={hidden ? "Show amounts" : "Hide amounts"} hitSlop={12} onPress={toggle} scaleTo={0.88} style={styles.eye}>
                <Ionicons color={HERO_TEXT} name={hidden ? "eye-outline" : "eye-off-outline"} size={19} />
              </PressableScale>
            </View>
            <AnimatedMoney hidden={hidden} style={styles.balance} value={remaining} />
            <View style={styles.usage}>
              <ProgressBar color={overspent ? "#FF9C93" : theme.accent} delay={200} label="Money used" progress={(usagePercent ?? (isSalary ? 100 : 0)) / 100} trackColor="rgba(255,255,255,0.18)" />
              <View style={styles.between}>
                <Text style={styles.heroMeta}>{hidden ? "Spent hidden" : `${formatMoney(expense)} spent`}</Text>
                <Text style={styles.heroMeta}>{usagePercent === null ? "No income yet" : `${formatPercent(usagePercent)} used`}</Text>
              </View>
            </View>
            {isSalary ? (
              <View style={styles.daily}>
                <Ionicons color={theme.accent} name={overspent ? "alert-circle" : daily === null ? "time" : "leaf"} size={20} />
                <Text style={styles.dailyText}>
                  {overspent
                    ? hidden ? "You're over your balance" : `You're over by ${formatMoney(-remaining)}`
                    : daily === null ? "Waiting for your next salary"
                    : hidden ? `${daysLeft} days left`
                    : `Safe to spend ${formatMoney(Math.floor(daily))} a day for ${daysLeft} day${daysLeft === 1 ? "" : "s"}`}
                </Text>
              </View>
            ) : null}
          </HeroCard>
          </ShrinkOnScroll>
        </Reveal>

        {isSalary ? <SalaryCheckIn source="dashboard" /> : null}

        <Reveal index={1}>
          <Card style={styles.facts}>
            {facts.map(([label, value], index) => (
              <View key={label} style={[styles.fact, index > 0 && { borderLeftColor: theme.border, borderLeftWidth: 1, paddingLeft: 14 }]}>
                <Text numberOfLines={1} style={[styles.factLabel, { color: theme.subText }]}>{label}</Text>
                <MoneyText hidden={hidden} style={[styles.factValue, { color: theme.text }]} value={value} />
              </View>
            ))}
          </Card>
        </Reveal>

        {!isSalary ? (
          <Reveal index={2}>
            <PressableScale accessibilityLabel="Open clients" onPress={() => router.push("/clients")} scaleTo={0.98} style={[styles.insight, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <IconTile color={theme.primary} icon="people" size={40} />
              <View style={styles.flex}>
                <Text style={[styles.insightTitle, { color: theme.text }]}>Clients</Text>
                <Text style={[styles.insightText, { color: theme.subText }]}>{owedTotal > 0 ? mask(`${formatMoney(owedTotal)} still owed to you`) : "See who pays you, and note who owes you"}</Text>
              </View>
              <Ionicons color={theme.subText} name="chevron-forward" size={18} />
            </PressableScale>
          </Reveal>
        ) : null}

        {insights.length > 0 ? (
          <View style={styles.insights}>
            {insights.slice(0, 3).map((insight, index) => (
              <Reveal key={insight.key} index={index + 2}>
                <PressableScale onPress={insight.onPress} style={[styles.insight, { backgroundColor: theme.card, borderColor: theme.border }]}>
                  <IconTile color={insight.color} icon={insight.icon} size={40} />
                  <View style={styles.flex}>
                    <Text style={[styles.insightTitle, { color: theme.text }]}>{insight.title}</Text>
                    <Text style={[styles.insightText, { color: theme.subText }]}>{insight.text}</Text>
                  </View>
                  <Ionicons color={theme.subText} name="chevron-forward" size={18} />
                </PressableScale>
              </Reveal>
            ))}
          </View>
        ) : null}

        <Reveal index={4}>
          <SectionHeader action="Open" onPress={() => router.push("/planner")} title="Subscriptions & loans" />
          <View style={styles.insights}>
            {upcoming.length > 0 ? (
              <>
                {nextCards.length > 0 ? <UpcomingCards hidden={hidden} items={nextCards} /> : null}
                <Text style={[styles.planTotal, { color: theme.subText }]}><Text style={{ color: theme.text, fontWeight: "800" }}>{hidden ? "₹ ••••" : formatMoney(getMonthlyCost(planning.bills))}</Text> every month · {upcoming.length} payment{upcoming.length === 1 ? "" : "s"}</Text>
              </>
            ) : null}
            {upcoming.length === 0 || found > 0 ? (
              <PressableScale onPress={() => router.push("/planner")} scaleTo={0.98} style={[styles.insight, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <IconTile color={theme.primary} icon={found > 0 ? "sparkles" : "repeat"} size={40} />
                <View style={styles.flex}>
                  <Text style={[styles.insightTitle, { color: theme.text }]}>{found > 0 ? `${found} found in your payments` : "Track what repeats"}</Text>
                  <Text style={[styles.insightText, { color: theme.subText }]}>{found > 0 ? "Check if they are subscriptions or loans" : "Add Netflix, a home loan or any EMI"}</Text>
                </View>
                <Ionicons color={theme.subText} name="chevron-forward" size={18} />
              </PressableScale>
            ) : null}
          </View>
        </Reveal>

        {categories.length > 0 ? (
          <Reveal index={5}>
            <SectionHeader action="See all" onPress={() => router.push("/analytics")} title="Where it goes" />
            <Card style={styles.categories}>
              {categories.slice(0, 4).map((item, index) => (
                <View key={item.key} style={styles.category}>
                  <View style={styles.between}>
                    <Text style={[styles.categoryName, { color: theme.text }]}>{item.key}</Text>
                    <Text style={[styles.categoryValue, { color: theme.subText }]}>{hidden ? formatPercent(item.share * 100) : formatMoney(item.value)}</Text>
                  </View>
                  <ProgressBar color={item.meta.color} delay={index * 90} label={`${item.key} share of spending`} progress={item.share} trackColor={theme.elevated} />
                </View>
              ))}
            </Card>
          </Reveal>
        ) : null}

        <Reveal index={6}>
          <SectionHeader action={items.length ? "See all" : undefined} onPress={() => router.push("/history")} title="Recent" />
          <Card style={styles.list}>
            {items.length === 0 ? (
              <EmptyState action="Add transaction" icon="receipt-outline" onPress={() => openSheet()} text="Add your first one to see where your money goes." title="No transactions yet" />
            ) : (
              items.slice(0, 5).map((item, index) => (
                <Reveal key={item.id} index={index}>
                  <TransactionRow hidden={hidden} item={item} onDelete={(target) => setSelected({ item: target, remove: true })} onPress={(target) => setSelected({ item: target, remove: false })} />
                </Reveal>
              ))
            )}
          </Card>
        </Reveal>
      </Screen>
      <TransactionDetails item={selected?.item ?? null} onClose={() => setSelected(null)} startDeleting={selected?.remove} />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  between: { flexDirection: "row", gap: 12, justifyContent: "space-between" },
  compact: { alignItems: "center", alignSelf: "center", flexDirection: "row", gap: 16, justifyContent: "space-between", maxWidth: 680, minHeight: 28, width: "100%" },
  compactLabel: { fontSize: 14, fontWeight: "700" },
  compactValue: { flexShrink: 1, fontSize: 19, fontVariant: ["tabular-nums"], fontWeight: "800" },
  heroTop: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  heroLabel: { color: HERO_MUTED, fontSize: 15, fontWeight: "600" },
  eye: { alignItems: "center", backgroundColor: "rgba(255,255,255,0.12)", borderRadius: 14, height: 40, justifyContent: "center", width: 40 },
  balance: { color: HERO_TEXT, fontSize: 44, fontWeight: "800", letterSpacing: -1.6, marginTop: 4 },
  usage: { gap: 10, marginTop: 20 },
  heroMeta: { color: HERO_MUTED, flexShrink: 1, fontSize: 13, fontVariant: ["tabular-nums"], fontWeight: "600" },
  daily: { alignItems: "center", backgroundColor: "rgba(255,255,255,0.09)", borderRadius: 16, flexDirection: "row", gap: 10, marginTop: 18, padding: 13 },
  dailyText: { color: HERO_TEXT, flex: 1, fontSize: 14, fontWeight: "700", lineHeight: 20 },
  facts: { flexDirection: "row", gap: 12 },
  fact: { flex: 1, gap: 5, minWidth: 0 },
  factLabel: { fontSize: 13, fontWeight: "600" },
  factValue: { fontSize: 17, fontWeight: "800" },
  insights: { gap: 10 },
  insight: { alignItems: "center", borderRadius: 20, borderWidth: 1, flexDirection: "row", gap: 13, padding: 14 },
  insightTitle: { fontSize: 15, fontWeight: "800" },
  insightText: { fontSize: 13, lineHeight: 19, marginTop: 2 },
  planTotal: { fontSize: 14, fontVariant: ["tabular-nums"], fontWeight: "600", lineHeight: 20, paddingVertical: 2, textAlign: "center" },
  categories: { gap: 18 },
  category: { gap: 9 },
  categoryName: { fontSize: 15, fontWeight: "700" },
  categoryValue: { fontSize: 14, fontVariant: ["tabular-nums"], fontWeight: "700" },
  list: { paddingVertical: 8 },
});
