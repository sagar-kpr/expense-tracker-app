import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { useTheme } from "@/context/ThemeContext";
import type { Period } from "@/features/useFinance";
import type { ExpenseRecord } from "@/repositories/expenseRepository";
import { formatPercent } from "@/services/financialMetrics";
import { getYearlyCost, isActive } from "@/services/planning";
import { getRecurringSpending } from "@/services/recurring";
import { usePlanningStore } from "@/store/usePlanningStore";
import { Card, ProgressBar, SectionHeader, StackedBars } from "@/ui";
import { formatMoney } from "@/utils/money";

/** Checked for colour blindness on the light and dark cards. */
const COLORS = ["#17886D", "#C98200"] as const;
const SHOWN_PERIODS = 6;

type Props = { grouped: ExpenseRecord[][]; history: { period: Period; expense: number }[]; selectedKey: string; hidden: boolean };

/** What subscriptions and loans cost over time. Empty until one is listed. */
export default function RecurringSection({ grouped, history, selectedKey, hidden }: Props) {
  const router = useRouter();
  const { theme } = useTheme();
  const bills = usePlanningStore((state) => state.planning.bills);
  const [picked, setPicked] = useState({ from: selectedKey, key: selectedKey });
  const money = (value: number) => (hidden ? "₹ ••••" : formatMoney(value));
  const months = useMemo(
    () => history.map(({ period, expense }, index) => ({ period, expense, ...getRecurringSpending(grouped[index], bills) })),
    [bills, grouped, history],
  );
  const tracked = bills.filter((bill) => bill.kind && isActive(bill));

  if (tracked.length === 0) return null;

  // Follow the period chosen above until the user taps a bar here.
  const activeKey = picked.from === selectedKey ? picked.key : selectedKey;
  const active = months.find(({ period }) => period.key === activeKey) || months[months.length - 1];
  const last = Math.max(months.indexOf(active) + 1, Math.min(SHOWN_PERIODS, months.length));
  const shown = months.slice(-SHOWN_PERIODS).includes(active) ? months.slice(-SHOWN_PERIODS) : months.slice(Math.max(last - SHOWN_PERIODS, 0), last);
  const hasPayments = shown.some(({ subscription, loan }) => subscription + loan > 0);
  const total = active.subscription + active.loan;
  const yearly = getYearlyCost(tracked.filter((bill) => bill.kind === "subscription"));
  const loans = tracked.filter((bill) => bill.kind === "loan" && bill.instalments);
  const loanTotal = loans.reduce((sum, bill) => sum + bill.amount * (bill.instalments || 0), 0);
  const loanPaid = loans.reduce((sum, bill) => sum + bill.amount * (bill.instalmentsPaid || 0), 0);

  return (
    <View>
      <SectionHeader action="Open" onPress={() => router.push("/planner")} title="Subscriptions & loans" />
      <Card style={styles.card}>
        <View accessibilityLiveRegion="polite">
          <Text style={[styles.label, { color: theme.subText }]}>Paid · {active.period.label}</Text>
          <Text style={[styles.total, { color: theme.text }]}>{money(total)}</Text>
          <Text style={[styles.label, { color: theme.subText }]}>{active.expense > 0 ? `${formatPercent((total / active.expense) * 100)} of your spending` : "No spending in this period"}</Text>
        </View>
        {hasPayments ? <View style={styles.legend}>
          {([["Subscriptions", active.subscription], ["Loans", active.loan]] as const).map(([label, value], index) => (
            <View key={label} style={styles.legendItem}>
              <View style={[styles.swatch, { backgroundColor: COLORS[index] }]} />
              <Text style={[styles.label, { color: theme.subText }]}>{label} <Text style={{ color: theme.text }}>{money(value)}</Text></Text>
            </View>
          ))}
        </View> : <Text style={[styles.label, { color: theme.subText }]}>The graph starts when the first payment is saved.</Text>}
        {hasPayments && shown.length > 1 ? (
          <StackedBars
            colors={COLORS}
            onSelect={(key) => setPicked({ from: selectedKey, key })}
            selectedKey={active.period.key}
            stacks={shown.map(({ period, subscription, loan }) => ({ key: period.key, label: period.shortLabel, accessibilityLabel: `${period.label}: subscriptions ${money(subscription)}, loans ${money(loan)}`, values: [subscription, loan] }))}
          />
        ) : null}
        {yearly > 0 ? (
          <View style={[styles.line, { borderTopColor: theme.border }]}>
            <Text style={[styles.body, styles.flex, { color: theme.text }]}>Subscriptions in a year</Text>
            <Text style={[styles.value, { color: theme.text }]}>{money(yearly)}</Text>
          </View>
        ) : null}
        {loanTotal > 0 ? (
          <View style={[styles.loan, { borderTopColor: theme.border }]}>
            <View style={styles.between}>
              <Text style={[styles.body, styles.flex, { color: theme.text }]}>Loan EMIs left</Text>
              <Text style={[styles.value, { color: theme.text }]}>{money(loanTotal - loanPaid)}</Text>
            </View>
            <ProgressBar color={COLORS[1]} height={8} label={`${formatPercent((loanPaid / loanTotal) * 100)} of loan EMIs paid`} progress={loanPaid / loanTotal} trackColor={theme.elevated} />
            <Text style={[styles.label, { color: theme.subText }]}>{formatPercent((loanPaid / loanTotal) * 100)} paid</Text>
          </View>
        ) : null}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  card: { gap: 16 },
  label: { fontSize: 13, fontVariant: ["tabular-nums"], fontWeight: "600", lineHeight: 19 },
  total: { fontSize: 27, fontVariant: ["tabular-nums"], fontWeight: "800", letterSpacing: -0.8 },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: 16, rowGap: 6 },
  legendItem: { alignItems: "center", flexDirection: "row", gap: 7 },
  swatch: { borderRadius: 4, height: 10, width: 10 },
  line: { alignItems: "center", borderTopWidth: 1, flexDirection: "row", gap: 12, paddingTop: 15 },
  loan: { borderTopWidth: 1, gap: 9, paddingTop: 15 },
  between: { alignItems: "center", flexDirection: "row", gap: 12 },
  body: { fontSize: 15, fontWeight: "700" },
  value: { fontSize: 16, fontVariant: ["tabular-nums"], fontWeight: "800" },
});
