import { useLocalSearchParams, useRouter } from "expo-router";
import { type ReactNode, useState } from "react";
import { Platform, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import MoneyText from "@/components/MoneyText";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { buildReportHtml, getHighlights, type ReportData } from "@/features/report/reportHtml";
import { useFinance } from "@/features/useFinance";
import { getTransactionTitle } from "@/services/transactionTitle";
import { getClientTotals } from "@/services/business";
import { sharePdf } from "@/services/shareDocument";
import { getCategoryChanges, getPeriodDays, getRunningTotals } from "@/services/trends";
import { Button, Card, Chip, Donut, EmptyState, HeroCard, Reveal, Screen, SectionHeader } from "@/ui";
import { toDate } from "@/utils/dates";

function Option({ label, text, value, onChange }: { label: string; text: string; value: boolean; onChange: (value: boolean) => void }) {
  const { theme } = useTheme();

  return (
    <View style={styles.option}>
      <View style={styles.flex}>
        <Text style={[styles.optionTitle, { color: theme.text }]}>{label}</Text>
        <Text style={[styles.text, { color: theme.subText }]}>{text}</Text>
      </View>
      <Switch accessibilityLabel={label} onValueChange={onChange} trackColor={{ false: theme.border, true: theme.primary }} value={value} />
    </View>
  );
}

const Fact = ({ label, children }: { label: string; children: ReactNode }) => <View style={styles.flex}><Text style={styles.heroLabel}>{label}</Text>{children}</View>;

export default function ReportScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ offset?: string }>();
  const { theme } = useTheme();
  const { userData } = useAuth();
  const [offset, setOffset] = useState(Math.max(Number(params.offset) || 0, 0));
  const [showIncome, setShowIncome] = useState(true);
  const [showTransactions, setShowTransactions] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState("");
  const finance = useFinance(offset);
  const { index, isSalary, items, period, periods } = finance;
  const elapsedEnd = period.current ? new Date(Math.min(Date.now() + 1, period.end.getTime())) : period.end;
  const running = getRunningTotals(items, period.start, getPeriodDays(period.start, elapsedEnd));
  const data: ReportData = {
    isSalary,
    current: period.current,
    name: (isSalary ? userData?.name : userData?.businessName || userData?.name) || "",
    period: `${period.start.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })} – ${new Date(period.end.getTime() - 1).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`,
    generated: new Date(),
    available: finance.available,
    spent: finance.expense,
    income: finance.income,
    remaining: finance.remaining,
    carryForward: finance.carryForward,
    baseSalary: finance.baseSalary,
    extraFunds: finance.extraFunds,
    categories: finance.categories.map((item) => ({ name: item.key, amount: item.value, share: item.share, color: item.meta.color })),
    clients: isSalary ? [] : getClientTotals(items).slice(0, 10),
    changes: finance.previousItems?.length ? getCategoryChanges(items, finance.previousItems) : [],
    daily: running.map((value, position) => Math.max(value - (running[position - 1] || 0), 0)),
    startDate: period.start,
    transactions: items
      .map((item) => ({ date: toDate(item.createdAt), title: getTransactionTitle(item.description, item.category), category: item.category || "Other", amount: Number(item.amount || 0), income: item.type === "income" }))
      .sort((left, right) => (left.date?.getTime() || 0) - (right.date?.getTime() || 0)),
  };
  const options = { showIncome, showTransactions };

  const share = async () => {
    if (sharing) return;
    setSharing(true);
    setError("");
    try {
      await sharePdf(buildReportHtml(data, options), `Expense report ${data.period}`);
    } catch (cause) {
      console.log("Report share error:", cause);
      setError("Could not create the report. Please try again.");
    } finally {
      setSharing(false);
    }
  };

  return (
    <Screen onBack={() => (router.canGoBack() ? router.back() : router.replace("/analytics"))} title="Monthly report">
      <ScrollView contentContainerStyle={styles.periods} horizontal showsHorizontalScrollIndicator={false}>
        {[...periods].reverse().map((item, position) => (
          <Chip key={item.key} label={item.current ? (isSalary ? "This cycle" : "This month") : item.start.toLocaleDateString("en-IN", { month: "short", year: "2-digit" })} onPress={() => setOffset(position)} selected={periods.length - 1 - position === index} />
        ))}
      </ScrollView>

      <Animated.View key={period.key} entering={FadeIn.duration(250)} style={styles.sections}>
        <Reveal>
          <HeroCard>
            <Text style={styles.heroLabel}>{data.period}</Text>
            <Text style={styles.heroTitle}>{isSalary ? "Salary cycle report" : "Business report"}</Text>
            <Text style={[styles.heroLabel, { marginTop: 20 }]}>Spent</Text>
            <MoneyText style={styles.heroTotal} value={data.spent} />
            <View style={styles.facts}>
              {showIncome ? <Fact label={isSalary ? "Available" : "Income"}><MoneyText style={styles.heroValue} value={data.available} /></Fact> : null}
              {showIncome ? (
                <Fact label={isSalary ? (data.remaining < 0 ? "Over by" : "Left") : data.remaining < 0 ? "Loss" : "Profit"}><MoneyText style={styles.heroValue} value={Math.abs(data.remaining)} /></Fact>
              ) : (
                <Fact label="Payments"><Text style={styles.heroValue}>{finance.expenseCount}</Text></Fact>
              )}
            </View>
          </HeroCard>
        </Reveal>

        {data.spent > 0 ? (
          <Reveal index={1}>
            <Card style={styles.preview}>
              <Donut segments={data.categories.map((item) => ({ key: item.name, value: item.amount, color: item.color }))} size={150} strokeWidth={17} trackColor={theme.elevated}>
                <Text style={[styles.optionTitle, { color: theme.text }]}>{data.categories.length}</Text>
                <Text style={[styles.text, { color: theme.subText }]}>categories</Text>
              </Donut>
              <View style={styles.highlights}>
                {getHighlights(data, options).map((text) => (
                  <View key={text} style={styles.highlight}>
                    <View style={[styles.dot, { backgroundColor: theme.primary }]} />
                    <Text style={[styles.text, styles.flex, { color: theme.text }]}>{text}</Text>
                  </View>
                ))}
              </View>
            </Card>
          </Reveal>
        ) : (
          <Card><EmptyState icon="document-text-outline" text="Choose another period above." title="Nothing spent in this period" /></Card>
        )}

        <Reveal index={2}>
          <SectionHeader title="What to include" />
          <Card style={styles.options}>
            <Option label={isSalary ? "Salary and balance" : "Income and profit"} onChange={setShowIncome} text="Turn off before sending it to someone else." value={showIncome} />
            <Option label="List of transactions" onChange={setShowTransactions} text={`${data.transactions.length} in this period, with their notes.`} value={showTransactions} />
          </Card>
        </Reveal>

        {error ? <Text accessibilityLiveRegion="polite" style={{ color: theme.danger, fontSize: 14 }}>{error}</Text> : null}
        <Button icon="share-outline" label={Platform.OS === "web" ? "Save as PDF" : "Share PDF"} loading={sharing} onPress={() => { void share(); }} />
      </Animated.View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  periods: { gap: 9 },
  sections: { gap: 22 },
  heroLabel: { color: "rgba(255,255,255,0.76)", fontSize: 13, fontWeight: "600" },
  heroTitle: { color: "#FFFFFF", fontSize: 24, fontWeight: "800", letterSpacing: -0.7, marginTop: 4 },
  heroValue: { color: "#FFFFFF", fontSize: 18, fontVariant: ["tabular-nums"], fontWeight: "800", marginTop: 3 },
  heroTotal: { color: "#C9F26B", fontSize: 38, fontWeight: "800", letterSpacing: -1.2 },
  facts: { flexDirection: "row", gap: 14, marginTop: 14 },
  preview: { gap: 20 },
  highlights: { gap: 11 },
  highlight: { flexDirection: "row", gap: 11 },
  dot: { borderRadius: 4, height: 7, marginTop: 7, width: 7 },
  text: { fontSize: 14, lineHeight: 21 },
  options: { gap: 18 },
  option: { alignItems: "center", flexDirection: "row", gap: 14 },
  optionTitle: { fontSize: 16, fontWeight: "800" },
});
