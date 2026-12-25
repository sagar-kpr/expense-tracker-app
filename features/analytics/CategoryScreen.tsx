import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { getCategoryMeta } from "@/components/categoryMeta";
import MoneyText from "@/components/MoneyText";
import { useTheme } from "@/context/ThemeContext";
import TransactionDetails from "@/features/transactions/TransactionDetails";
import TransactionRow from "@/features/transactions/TransactionRow";
import { useFinance } from "@/features/useFinance";
import type { ExpenseRecord } from "@/repositories/expenseRepository";
import { getTransactionTotals } from "@/services/financialMetrics";
import { getBudgetStatus } from "@/services/planning";
import { onlySpending } from "@/services/trends";
import { useAmountVisibilityStore } from "@/store/useAmountVisibilityStore";
import { usePlanningStore } from "@/store/usePlanningStore";
import { AnimatedMoney, BarChart, Button, Card, EmptyState, IconButton, IconTile, ProgressBar, Reveal, Screen, SectionHeader } from "@/ui";
import { formatMoney } from "@/utils/money";

const VISIBLE_ROWS = 40;

export default function CategoryScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ name: string; offset?: string }>();
  const name = params.name || "Other";
  const { theme } = useTheme();
  const { hidden, toggle } = useAmountVisibilityStore();
  const budget = usePlanningStore((state) => state.planning.budgets[name]);
  const { grouped, index, isSalary, period, periods, previousItems } = useFinance(Math.max(Number(params.offset) || 0, 0));
  const [selected, setSelected] = useState<{ item: ExpenseRecord; remove: boolean } | null>(null);
  const inCategory = (items: ExpenseRecord[]) => onlySpending(items).filter((item) => (item.category || "Other") === name);
  const items = inCategory(grouped[index]);
  const { expense: spent, averageExpense } = getTransactionTotals(items);
  const previous = previousItems ? getTransactionTotals(inCategory(previousItems)).expense : null;
  const difference = previous === null ? null : spent - previous;
  const trend = periods.slice(-6).map((item, position, visible) => ({
    key: item.key,
    label: item.shortLabel,
    value: getTransactionTotals(inCategory(grouped[periods.length - visible.length + position])).expense,
    highlighted: item.key === period.key,
  }));
  const status = budget ? getBudgetStatus(spent, budget) : null;
  const budgetColor = status?.state === "over" ? theme.danger : status?.state === "near" ? theme.warning : theme.primary;
  const meta = getCategoryMeta(name);

  return (
    <>
      <Screen eyebrow={period.label} onBack={() => (router.canGoBack() ? router.back() : router.replace("/analytics"))} right={<IconButton icon={hidden ? "eye-outline" : "eye-off-outline"} label={hidden ? "Show amounts" : "Hide amounts"} onPress={toggle} />} title={name}>
        <Reveal>
          <Card style={styles.summary}>
            <View style={styles.row}>
              <IconTile color={meta.color} icon={meta.icon} size={52} />
              <View style={styles.flex}>
                <Text style={[styles.label, { color: theme.subText }]}>Spent</Text>
                <AnimatedMoney hidden={hidden} style={[styles.total, { color: theme.text }]} value={spent} />
              </View>
            </View>
            {difference !== null ? (
              <Text style={[styles.body, { color: Math.abs(difference) < 1 ? theme.subText : difference > 0 ? theme.danger : theme.primary }]}>
                {Math.abs(difference) < 1 ? "Same as" : hidden ? (difference > 0 ? "More than" : "Less than") : `${formatMoney(Math.abs(difference))} ${difference > 0 ? "more" : "less"} than`} {period.current ? "this point last" : "the previous"} {isSalary ? "cycle" : "month"}
              </Text>
            ) : null}
            <View style={[styles.facts, { borderTopColor: theme.border }]}>
              <View style={styles.flex}>
                <Text style={[styles.label, { color: theme.subText }]}>Payments</Text>
                <Text style={[styles.fact, { color: theme.text }]}>{items.length}</Text>
              </View>
              <View style={styles.flex}>
                <Text style={[styles.label, { color: theme.subText }]}>Average</Text>
                <MoneyText hidden={hidden} style={[styles.fact, { color: theme.text }]} value={averageExpense} />
              </View>
            </View>
          </Card>
        </Reveal>

        {period.current ? (
          <Reveal index={1}>
            <SectionHeader action={budget ? "Edit" : undefined} onPress={() => router.push("/planner")} title="Budget" />
            {status && budget ? (
              <Card style={styles.budget}>
                <View style={styles.between}>
                  <Text style={[styles.body, { color: theme.text }]}>{hidden ? "₹ ••••" : `${formatMoney(Math.abs(budget - spent))} ${spent > budget ? "over" : "left"}`}</Text>
                  <Text style={[styles.body, { color: budgetColor }]}>{Math.round(status.ratio * 100)}%</Text>
                </View>
                <ProgressBar color={budgetColor} label={`${name} budget used`} progress={status.ratio} trackColor={theme.elevated} />
              </Card>
            ) : (
              <Button icon="speedometer-outline" label="Set a budget" onPress={() => router.push("/planner")} tone="soft" />
            )}
          </Reveal>
        ) : null}

        {trend.length > 1 ? (
          <Reveal index={2}>
            <SectionHeader title={isSalary ? "By cycle" : "By month"} />
            <Card><BarChart bars={trend} hidden={hidden} /></Card>
          </Reveal>
        ) : null}

        <Reveal index={3}>
          <SectionHeader title="Transactions" />
          <Card style={styles.list}>
            {items.length === 0 ? <EmptyState icon={meta.icon} text="Choose another period in Analytics to see older ones." title="Nothing in this period" /> : null}
            {items.slice(0, VISIBLE_ROWS).map((item) => <TransactionRow key={item.id} hidden={hidden} item={item} onDelete={(target) => setSelected({ item: target, remove: true })} onPress={(target) => setSelected({ item: target, remove: false })} />)}
            {items.length > VISIBLE_ROWS ? <Text style={[styles.label, { color: theme.subText, paddingVertical: 12, textAlign: "center" }]}>Showing the latest {VISIBLE_ROWS} of {items.length}. Use History to see the rest.</Text> : null}
          </Card>
        </Reveal>
      </Screen>
      <TransactionDetails item={selected?.item ?? null} onClose={() => setSelected(null)} startDeleting={selected?.remove} />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  row: { alignItems: "center", flexDirection: "row", gap: 16 },
  between: { flexDirection: "row", justifyContent: "space-between" },
  summary: { gap: 16 },
  label: { fontSize: 13, fontWeight: "600" },
  total: { fontSize: 32, fontWeight: "800", letterSpacing: -1 },
  body: { fontSize: 15, fontVariant: ["tabular-nums"], fontWeight: "700", lineHeight: 22 },
  facts: { borderTopWidth: 1, flexDirection: "row", gap: 16, paddingTop: 16 },
  fact: { fontSize: 18, fontVariant: ["tabular-nums"], fontWeight: "800", marginTop: 4 },
  budget: { gap: 14 },
  list: { paddingVertical: 8 },
});
