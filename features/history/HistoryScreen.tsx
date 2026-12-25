import { Ionicons } from "@expo/vector-icons";
import { useCallback, useDeferredValue, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";

import useScreenLayout from "@/components/useScreenLayout";
import { useExpense } from "@/context/ExpenseContext";
import { useTheme } from "@/context/ThemeContext";
import DateField from "@/features/history/DateField";
import { exportHistory } from "@/features/history/exportHistory";
import TransactionDetails from "@/features/transactions/TransactionDetails";
import TransactionRow from "@/features/transactions/TransactionRow";
import { useFinance } from "@/features/useFinance";
import type { ExpenseRecord } from "@/repositories/expenseRepository";
import { getTransactionTotals } from "@/services/financialMetrics";
import { addMoney } from "@/services/salaryMath";
import { useAmountVisibilityStore } from "@/store/useAmountVisibilityStore";
import { AnimatedMoney, Button, Card, Chip, EmptyState, IconButton, Segmented, Sheet } from "@/ui";
import { formatDay, formatRelativeDay, startOfDay, toDate } from "@/utils/dates";
import { formatMoney } from "@/utils/money";

type Range = "period" | "today" | "week" | "all" | "custom";
type TypeFilter = "all" | "expense" | "income";
type Row = { key: string; day: string; spent: number } | { key: string; item: ExpenseRecord };

const TYPES = [{ value: "all", label: "All" }, { value: "expense", label: "Money out" }, { value: "income", label: "Money in" }] as const;
const PAGE_SIZE = 30;
const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

export default function HistoryScreen() {
  const { theme } = useTheme();
  const layout = useScreenLayout();
  const { expenses } = useExpense();
  const { isSalary, period } = useFinance();
  const { hidden, toggle } = useAmountVisibilityStore();
  const [search, setSearch] = useState("");
  const [type, setType] = useState<TypeFilter>("all");
  const [range, setRange] = useState<Range>("period");
  const [category, setCategory] = useState<string | null>(null);
  const [custom, setCustom] = useState(() => ({ from: addDays(startOfDay(new Date()), -30), to: startOfDay(new Date()) }));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selected, setSelected] = useState<{ item: ExpenseRecord; remove: boolean } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState("");
  const [page, setPage] = useState<{ filters: unknown; count: number }>({ filters: null, count: PAGE_SIZE });
  const periodStart = period.start.getTime();
  const periodEnd = period.end.getTime();

  // Controls respond at once; the list follows as soon as it is ready.
  const filters = useMemo(() => ({ search, type, range, category, custom, periodStart, periodEnd }), [category, custom, periodEnd, periodStart, range, search, type]);
  const applied = useDeferredValue(filters);
  const updating = applied !== filters;

  // Dates and search text are prepared once, not on every filter change.
  const indexed = useMemo(
    () =>
      expenses
        .map((item) => ({ item, date: toDate(item.createdAt), text: `${item.description || ""} ${item.category || ""} ${item.amount}`.toLowerCase() }))
        .sort((left, right) => (right.date?.getTime() || 0) - (left.date?.getTime() || 0)),
    [expenses],
  );
  const categories = useMemo(() => [...new Set(expenses.map((item) => item.category || "Other"))].sort(), [expenses]);

  const { matches, totals } = useMemo(() => {
    const today = startOfDay(new Date());
    const { from, to } = applied.custom;
    const limits: Record<Range, [Date, Date] | null> = {
      all: null,
      custom: from <= to ? [from, addDays(to, 1)] : [to, addDays(from, 1)],
      period: [new Date(applied.periodStart), new Date(applied.periodEnd)],
      today: [today, addDays(today, 1)],
      week: [addDays(today, -((today.getDay() + 6) % 7)), addDays(today, 1)],
    };
    const limit = limits[applied.range];
    const query = applied.search.trim().toLowerCase();
    const found = indexed.filter(
      ({ item, date, text }) =>
        (!limit || Boolean(date && date >= limit[0] && date < limit[1])) &&
        (applied.type === "all" || (item.type || "expense") === applied.type) &&
        (!applied.category || (item.category || "Other") === applied.category) &&
        (!query || text.includes(query)),
    );

    return { matches: found, totals: getTransactionTotals(found.map(({ item }) => item)) };
  }, [applied, indexed]);

  const visibleCount = page.filters === applied ? page.count : PAGE_SIZE;
  const hasMore = matches.length > visibleCount;

  const rows = useMemo(() => {
    const spentByDay = new Map<number, number>();
    const dayOf = (date: Date | null) => (date ? startOfDay(date).getTime() : 0);

    for (const { item, date } of matches) {
      if (item.type !== "income") spentByDay.set(dayOf(date), addMoney(spentByDay.get(dayOf(date)) || 0, Number(item.amount || 0)));
    }

    const result: Row[] = [];
    let currentDay: number | null = null;

    for (const { item, date } of matches.slice(0, visibleCount)) {
      const day = dayOf(date);
      if (day !== currentDay) {
        currentDay = day;
        result.push({ key: `day-${day}`, day: formatRelativeDay(date), spent: spentByDay.get(day) || 0 });
      }
      result.push({ key: item.id, item });
    }

    return result;
  }, [matches, visibleCount]);

  const openItem = useCallback((item: ExpenseRecord) => setSelected({ item, remove: false }), []);
  const deleteItem = useCallback((item: ExpenseRecord) => setSelected({ item, remove: true }), []);
  const renderItem = useCallback(
    ({ item: row }: { item: Row }) =>
      "item" in row ? (
        <TransactionRow hidden={hidden} item={row.item} onDelete={deleteItem} onPress={openItem} showDate={false} />
      ) : (
        <View style={styles.section}>
          <Text style={[styles.day, { color: theme.text }]}>{row.day}</Text>
          {row.spent > 0 ? <Text style={[styles.label, { color: theme.subText }]}>{hidden ? "••••" : `-${formatMoney(row.spent)}`}</Text> : null}
        </View>
      ),
    [deleteItem, hidden, openItem, theme],
  );

  const ranges: { value: Range; label: string }[] = [
    { value: "period", label: isSalary ? "This cycle" : "This month" },
    { value: "today", label: "Today" },
    { value: "week", label: "This week" },
    { value: "all", label: "All time" },
    ...(range === "custom" ? [{ value: "custom" as const, label: `${formatDay(custom.from)} – ${formatDay(custom.to)}` }] : []),
  ];
  const filtered = Boolean(search || category || type !== "all" || range !== "all");

  const runExport = async () => {
    if (exporting) return;
    if (matches.length === 0) {
      setNotice("There are no transactions to export.");
      return;
    }

    setExporting(true);
    setNotice("");
    try {
      await exportHistory(matches.map(({ item }) => item), range === "period" ? period.label : ranges.find((item) => item.value === range)?.label || "");
    } catch (error) {
      console.log("History export error:", error);
      setNotice("Could not create the PDF. Please try again.");
    } finally {
      setExporting(false);
    }
  };

  const header = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>History</Text>
        <IconButton icon={hidden ? "eye-outline" : "eye-off-outline"} label={hidden ? "Show amounts" : "Hide amounts"} onPress={toggle} />
        <IconButton icon={exporting ? "hourglass-outline" : "share-outline"} label="Export as PDF" onPress={runExport} />
      </View>
      {notice ? <Animated.Text accessibilityLiveRegion="polite" entering={FadeIn} exiting={FadeOut} style={{ color: theme.danger }}>{notice}</Animated.Text> : null}
      <View style={styles.searchRow}>
        <View style={[styles.search, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Ionicons color={theme.subText} name="search" size={19} />
          <TextInput accessibilityLabel="Search transactions" onChangeText={setSearch} placeholder="Search note, category or amount" placeholderTextColor={theme.subText} returnKeyType="search" style={[styles.input, { color: theme.text }]} value={search} />
        </View>
        <IconButton badge={category || range === "custom" ? 1 : undefined} icon="options-outline" label="More filters" onPress={() => setFiltersOpen(true)} />
      </View>
      <Segmented onChange={setType} options={TYPES} value={type} />
      <ScrollView contentContainerStyle={styles.chips} horizontal showsHorizontalScrollIndicator={false}>
        {ranges.map((item) => <Chip key={item.value} label={item.label} onPress={() => setRange(item.value)} selected={item.value === range} />)}
        {category ? <Chip icon="close" label={category} onPress={() => setCategory(null)} selected /> : null}
      </ScrollView>
      <Card style={styles.totals}>
        <View style={styles.flex}>
          <Text style={[styles.label, { color: theme.subText }]}>Money out</Text>
          <AnimatedMoney hidden={hidden} style={[styles.total, { color: theme.text }]} value={totals.expense} />
        </View>
        <View style={styles.flex}>
          <Text style={[styles.label, { color: theme.subText }]}>Money in</Text>
          <AnimatedMoney hidden={hidden} style={[styles.total, { color: theme.primary }]} value={totals.income} />
        </View>
      </Card>
      <View style={styles.status}>
        <Text accessibilityLiveRegion="polite" style={[styles.label, { color: theme.subText }]}>{updating ? "Updating…" : `${matches.length.toLocaleString("en-IN")} transaction${matches.length === 1 ? "" : "s"}`}</Text>
        {updating ? <ActivityIndicator color={theme.primary} size="small" /> : null}
      </View>
    </View>
  );

  return (
    <>
      <FlatList
        contentContainerStyle={[styles.content, layout.contentStyle]}
        data={rows}
        initialNumToRender={12}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(row) => row.key}
        ListEmptyComponent={
          <EmptyState action={filtered && expenses.length ? "Clear filters" : undefined} icon="search-outline" onPress={() => { setSearch(""); setCategory(null); setType("all"); setRange("all"); }} text={expenses.length ? "Try a different search or date." : "Transactions you add will appear here."} title={expenses.length ? "No matches" : "No transactions yet"} />
        }
        ListFooterComponent={hasMore ? <View style={styles.more}><ActivityIndicator color={theme.primary} /><Text style={[styles.label, { color: theme.subText }]}>Loading more</Text></View> : null}
        ListHeaderComponent={header}
        maxToRenderPerBatch={10}
        onEndReached={() => { if (hasMore) setPage({ filters: applied, count: visibleCount + PAGE_SIZE }); }}
        onEndReachedThreshold={0.6}
        renderItem={renderItem}
        showsVerticalScrollIndicator={false}
        style={{ backgroundColor: theme.background, flex: 1 }}
        windowSize={7}
      />
      <Sheet onClose={() => setFiltersOpen(false)} title="Filters" visible={filtersOpen}>
        <Text style={[styles.label, { color: theme.subText }]}>Category</Text>
        <View style={styles.wrap}>
          <Chip label="All" onPress={() => setCategory(null)} selected={!category} />
          {categories.map((item) => <Chip key={item} label={item} onPress={() => setCategory(item)} selected={item === category} />)}
        </View>
        <DateField label="From" onChange={(from) => { setCustom({ ...custom, from: startOfDay(from) }); setRange("custom"); }} value={custom.from} />
        <DateField label="To" onChange={(to) => { setCustom({ ...custom, to: startOfDay(to) }); setRange("custom"); }} value={custom.to} />
        <Button label={`Show ${matches.length} transaction${matches.length === 1 ? "" : "s"}`} onPress={() => setFiltersOpen(false)} />
      </Sheet>
      <TransactionDetails item={selected?.item ?? null} onClose={() => setSelected(null)} startDeleting={selected?.remove} />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  content: { alignSelf: "center", maxWidth: 720, width: "100%" },
  header: { gap: 16, marginBottom: 4 },
  titleRow: { alignItems: "center", flexDirection: "row", gap: 10 },
  title: { flex: 1, fontSize: 30, fontWeight: "800", letterSpacing: -0.8 },
  searchRow: { flexDirection: "row", gap: 10 },
  search: { alignItems: "center", borderRadius: 16, borderWidth: 1, flex: 1, flexDirection: "row", gap: 10, minWidth: 0, paddingHorizontal: 14 },
  input: { flex: 1, fontSize: 15, minHeight: 44, minWidth: 0 },
  chips: { gap: 9 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  totals: { flexDirection: "row", gap: 16 },
  total: { fontSize: 21, fontWeight: "800", marginTop: 5 },
  label: { fontSize: 13, fontVariant: ["tabular-nums"], fontWeight: "600" },
  status: { alignItems: "center", flexDirection: "row", gap: 9, minHeight: 20 },
  section: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", paddingBottom: 4, paddingTop: 18 },
  day: { fontSize: 16, fontWeight: "800" },
  more: { alignItems: "center", flexDirection: "row", gap: 10, justifyContent: "center", paddingVertical: 22 },
});
