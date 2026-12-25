import { useState } from "react";
import { useRouter } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { getCategoryMeta } from "@/components/categoryMeta";
import Animated, { FadeIn } from "react-native-reanimated";

import MoneyText from "@/components/MoneyText";
import { useTheme } from "@/context/ThemeContext";
import CategoryDonut, { type CategorySlice } from "@/features/analytics/CategoryDonut";
import RecurringSection from "@/features/analytics/RecurringSection";
import { useFinance } from "@/features/useFinance";
import { getClientTotals } from "@/services/business";
import { formatPercent, getBusinessMetrics, getChangePercent } from "@/services/financialMetrics";
import { forecastSpending, isActive } from "@/services/planning";
import { getCategoryChanges, getDayIndex, getPeriodDays, getRunningTotals, pickSlices } from "@/services/trends";
import { useAmountVisibilityStore } from "@/store/useAmountVisibilityStore";
import { usePlanningStore } from "@/store/usePlanningStore";
import { BarChart, Button, Card, Chip, EmptyState, IconButton, IconTile, LineChart, PairedBars, PressableScale, ProgressBar, Reveal, Screen, SectionHeader } from "@/ui";
import { toDate } from "@/utils/dates";
import { formatMoney } from "@/utils/money";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function AnalyticsScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const { hidden, toggle } = useAmountVisibilityStore();
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const finance = useFinance(offset);
  const { available, categories, expense, history, income, index, isSalary, items, period, periods, previousExpense, previousItems, previousPeriod, remaining, spendingLimit } = finance;
  const change = previousExpense === null ? null : getChangePercent(expense, previousExpense);
  const forecast = period.current ? forecastSpending(expense, period.start, period.end) : null;
  const hasRecurring = usePlanningStore((state) => state.planning.bills.some((bill) => bill.kind && isActive(bill)));
  const top = pickSlices(categories, 5);
  const rest = categories.filter((item) => !top.includes(item)).reduce((sum, item) => sum + item.value, 0);
  const slices: CategorySlice[] = [
    ...top.map((item) => ({ key: item.key, label: item.key, icon: item.meta.icon, value: item.value, color: item.meta.color })),
    ...(rest > 0 ? [{ key: "rest", label: "Everything else", icon: "grid" as const, value: rest, color: theme.subText }] : []),
  ];
  const picked = slices.find((slice) => slice.key === selected);
  const weekdays = WEEKDAYS.map((label) => ({ key: label, label, value: 0, highlighted: false }));

  for (const item of items) {
    const date = item.type === "income" ? null : toDate(item.createdAt);
    if (date) weekdays[(date.getDay() + 6) % 7].value += Number(item.amount || 0);
  }
  const busiest = weekdays.reduce((best, day) => (day.value > best.value ? day : best));
  if (busiest.value > 0) busiest.highlighted = true;

  const topClients = isSalary ? [] : getClientTotals(items).slice(0, 3);
  const unit = isSalary ? "cycle" : "month";
  const previousName = period.current ? `this point last ${unit}` : `the previous ${unit}`;
  const days = getPeriodDays(period.start, period.end);
  const shownDays = period.current ? Math.min(getDayIndex(period.start, new Date()) + 1, days) : days;
  const running = getRunningTotals(items, period.start, shownDays);
  const previousRunning = previousPeriod ? getRunningTotals(finance.grouped[index - 1], previousPeriod.start, getPeriodDays(previousPeriod.start, previousPeriod.end)) : [];
  const changes = previousItems && previousItems.length > 0 ? getCategoryChanges(items, previousItems).slice(0, 3) : [];
  const openCategory = (name: string) => router.push({ pathname: "/category", params: { name, offset: String(offset) } });

  const result = isSalary
    ? { label: remaining < 0 ? "Overspent" : "Saved", percent: finance.savingsPercent }
    : { label: remaining < 0 ? "Loss" : "Profit", percent: getBusinessMetrics(income, expense).profitMargin };

  return (
    <Screen eyebrow={period.label} right={<View style={styles.headerActions}><IconButton icon="document-text-outline" label="Monthly report" onPress={() => router.push({ pathname: "/report", params: { offset: String(offset) } })} /><IconButton icon={hidden ? "eye-outline" : "eye-off-outline"} label={hidden ? "Show amounts" : "Hide amounts"} onPress={toggle} /></View>} title="Analytics">
      <ScrollView contentContainerStyle={styles.periods} horizontal showsHorizontalScrollIndicator={false}>
        {[...periods].reverse().map((item, position) => (
          <Chip key={item.key} label={item.current ? (isSalary ? "This cycle" : "This month") : item.start.toLocaleDateString("en-IN", { month: "short", year: "2-digit" })} onPress={() => { setOffset(position); setSelected(null); }} selected={periods.length - 1 - position === index} />
        ))}
      </ScrollView>

      <Animated.View key={period.key} entering={FadeIn.duration(260)} style={styles.sections}>
        <Reveal>
          <Card style={styles.center}>
            {expense > 0 ? (
              <>
                <CategoryDonut hidden={hidden} onSelect={setSelected} selectedKey={picked?.key ?? null} slices={slices} total={expense} />
                <Text style={[styles.compare, { color: change === null || change === 0 ? theme.subText : change > 0 ? theme.danger : theme.primary }]}>
                  {change === null ? "No earlier spending to compare" : change === 0 ? `Same as ${previousName}` : `${formatPercent(Math.abs(change))} ${change > 0 ? "more" : "less"} than ${previousName}`}
                </Text>
                {picked ? (
                  <View style={styles.actions}>
                    <Button label="Show all" onPress={() => setSelected(null)} style={styles.action} tone="soft" />
                    {picked.key !== "rest" ? <Button label="See details" onPress={() => openCategory(picked.key)} style={styles.action} /> : null}
                  </View>
                ) : null}
              </>
            ) : (
              <EmptyState icon="pie-chart-outline" text="Expenses you add will be broken down here." title="Nothing spent in this period" />
            )}
          </Card>
        </Reveal>

        <View style={styles.pair}>
          <Reveal index={1} style={styles.flex}>
            <Card style={styles.stat}>
              <Text style={[styles.label, { color: theme.subText }]}>{isSalary ? "Available" : "Income"}</Text>
              <MoneyText hidden={hidden} style={[styles.statValue, { color: theme.text }]} value={available} />
            </Card>
          </Reveal>
          <Reveal index={2} style={styles.flex}>
            <Card style={styles.stat}>
              <Text style={[styles.label, { color: theme.subText }]}>{result.label}{result.percent !== null ? ` · ${formatPercent(Math.abs(result.percent))}` : ""}</Text>
              <MoneyText hidden={hidden} style={[styles.statValue, { color: remaining < 0 ? theme.danger : theme.primary }]} value={Math.abs(remaining)} />
            </Card>
          </Reveal>
        </View>

        {hasRecurring ? <Reveal index={3}><RecurringSection grouped={finance.grouped} hidden={hidden} history={history} selectedKey={period.key} /></Reveal> : null}

        {!isSalary && history.some((item) => item.income > 0 || item.expense > 0) ? (
          <Reveal index={3}>
            <SectionHeader title="Income and expense" />
            <Card><PairedBars hidden={hidden} pairs={history.slice(-6).map((item) => ({ key: item.period.key, label: item.period.shortLabel, income: item.income, expense: item.expense }))} selectedKey={period.key} /></Card>
          </Reveal>
        ) : null}

        {!isSalary && topClients.length > 0 ? (
          <Reveal index={3}>
            <SectionHeader action="See all" onPress={() => router.push("/clients")} title="Top clients" />
            <Card style={styles.changes}>
              {topClients.map((client) => (
                <View key={client.key} style={styles.category}>
                  <View style={[styles.flex, { gap: 8 }]}>
                    <View style={styles.between}>
                      <Text numberOfLines={1} style={[styles.name, { color: theme.text }]}>{client.name}</Text>
                      <Text style={[styles.amount, { color: theme.text }]}>{hidden ? "₹ ••••" : formatMoney(client.amount)}</Text>
                    </View>
                    <ProgressBar color={theme.primary} height={6} label={`${client.name} share of income`} progress={client.share} trackColor={theme.elevated} />
                  </View>
                </View>
              ))}
            </Card>
          </Reveal>
        ) : null}

        {expense > 0 ? (
          <Reveal index={3}>
            <SectionHeader title={period.current ? "Spending so far" : "Spending by day"} />
            <Card>
              <LineChart
                current={running}
                currentLabel={period.current ? `This ${unit}` : period.shortLabel}
                days={days}
                dayLabel={(day) => `Day ${day + 1}`}
                hidden={hidden}
                previous={previousRunning}
                previousLabel={previousPeriod ? `Previous ${unit}` : `No earlier ${unit}`}
              />
            </Card>
          </Reveal>
        ) : null}

        {changes.length > 0 ? (
          <Reveal index={3}>
            <SectionHeader title="What changed" />
            <Card style={styles.changes}>
              <Text style={[styles.label, { color: theme.subText }]}>Compared with {previousName}</Text>
              {changes.map((change) => {
                const up = change.difference > 0;
                const meta = getCategoryMeta(change.category);
                return (
                  <PressableScale key={change.category} accessibilityHint="Opens category details" onPress={() => openCategory(change.category)} scaleTo={0.98} style={styles.category}>
                    <IconTile color={meta.color} icon={meta.icon} size={40} />
                    <Text style={[styles.name, styles.flex, { color: theme.text }]}>{change.category}</Text>
                    <Text style={[styles.amount, { color: up ? theme.danger : theme.primary }]}>{hidden ? (up ? "Up" : "Down") : `${up ? "+" : "-"}${formatMoney(Math.abs(change.difference))}`}</Text>
                  </PressableScale>
                );
              })}
            </Card>
          </Reveal>
        ) : null}

        {forecast ? (
          <Reveal index={3}>
            <SectionHeader title="Forecast" />
            <Card style={styles.forecast}>
              <View style={styles.between}>
                <Text style={[styles.body, styles.flex, { color: theme.text }]}>
                  {hidden ? "Show amounts to see your forecast." : `At this pace you'll spend about ${formatMoney(forecast.projected)}.`}
                </Text>
                <Text style={[styles.label, { color: theme.subText }]}>Day {forecast.daysElapsed} of {forecast.totalDays}</Text>
              </View>
              <ProgressBar color={spendingLimit > 0 && forecast.projected > spendingLimit ? theme.danger : theme.primary} label={isSalary ? "Forecast share of available money" : "Forecast share of usual income"} progress={spendingLimit > 0 ? forecast.projected / spendingLimit : 0} trackColor={theme.elevated} />
            </Card>
          </Reveal>
        ) : null}

        {categories.length > 0 ? (
          <Reveal index={4}>
            <SectionHeader title="Categories" />
            <Card style={styles.categories}>
              {categories.map((item, position) => (
                <PressableScale key={item.key} accessibilityHint="Opens category details" onPress={() => openCategory(item.key)} scaleTo={0.98} style={styles.category}>
                  <IconTile color={item.meta.color} icon={item.meta.icon} size={40} />
                  <View style={[styles.flex, { gap: 8 }]}>
                    <View style={styles.between}>
                      <Text style={[styles.name, { color: theme.text }]}>{item.key}</Text>
                      <Text style={[styles.amount, { color: theme.text }]}>{hidden ? "₹ ••••" : formatMoney(item.value)}</Text>
                    </View>
                    <ProgressBar color={item.meta.color} delay={position * 70} height={6} label={`${item.key}, ${formatPercent(item.share * 100)}`} progress={item.share} trackColor={theme.elevated} />
                  </View>
                </PressableScale>
              ))}
            </Card>
          </Reveal>
        ) : null}

        {expense > 0 ? (
          <Reveal index={5}>
            <SectionHeader title={`${busiest.label} is your biggest spending day`} />
            <Card><BarChart bars={weekdays} hidden={hidden} /></Card>
          </Reveal>
        ) : null}

        {isSalary && history.length > 1 ? (
          <Reveal index={6}>
            <SectionHeader title="Spending over time" />
            <Card><BarChart bars={history.slice(-6).map((item) => ({ key: item.period.key, label: item.period.shortLabel, value: item.expense, highlighted: item.period.key === period.key }))} hidden={hidden} /></Card>
          </Reveal>
        ) : null}
      </Animated.View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  sections: { gap: 22 },
  headerActions: { flexDirection: "row", gap: 10 },
  periods: { gap: 9 },
  center: { gap: 18, paddingVertical: 26 },
  label: { fontSize: 13, fontWeight: "600" },
  actions: { flexDirection: "row", gap: 10 },
  action: { flex: 1, paddingHorizontal: 10 },
  compare: { fontSize: 14, fontWeight: "700", textAlign: "center" },
  pair: { flexDirection: "row", gap: 12 },
  stat: { gap: 7 },
  statValue: { fontSize: 21, fontWeight: "800", letterSpacing: -0.4 },
  forecast: { gap: 14 },
  between: { alignItems: "center", flexDirection: "row", gap: 12, justifyContent: "space-between" },
  body: { fontSize: 15, fontWeight: "700", lineHeight: 22 },
  categories: { gap: 18 },
  changes: { gap: 14 },
  category: { alignItems: "center", flexDirection: "row", gap: 13 },
  name: { flexShrink: 1, fontSize: 15, fontWeight: "700" },
  amount: { fontSize: 14, fontVariant: ["tabular-nums"], fontWeight: "700" },
});
