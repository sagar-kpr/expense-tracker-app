import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { memo, useCallback, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown, FadeOut, SlideInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { getCategoryMeta } from "@/components/categoryMeta";
import ScreenSkeleton from "@/components/ScreenSkeleton";
import useScreenLayout from "@/components/useScreenLayout";
import { useExpense } from "@/context/ExpenseContext";
import { type BulkApprovalResult, type PendingTransaction, usePendingTransactions } from "@/context/PendingTransactionContext";
import { useTheme } from "@/context/ThemeContext";
import NotificationAccessCard from "@/features/review/NotificationAccessCard";
import ReviewDetails from "@/features/review/ReviewDetails";
import { getTransactionTotals } from "@/services/financialMetrics";
import { getListedCategory } from "@/services/recurring";
import { getTransactionTitle, learnCategories, suggestCategory } from "@/services/transactionTitle";
import { useCelebration } from "@/store/useCelebration";
import { usePlanningStore } from "@/store/usePlanningStore";
import { Button, Card, EmptyState, IconButton, IconTile, Segmented, Sheet } from "@/ui";
import { formatRelativeDay, toDate } from "@/utils/dates";
import { formatMoney } from "@/utils/money";

type Filter = "all" | "expense" | "income";
const FILTERS = [{ value: "all", label: "All" }, { value: "expense", label: "Money out" }, { value: "income", label: "Money in" }] as const;
const PAGE_SIZE = 25;
const plural = (count: number) => `${count} transaction${count === 1 ? "" : "s"}`;
const REASONS: Record<BulkApprovalResult["skipped"][number]["reason"], string> = {
  "closed-cycle": "from a finished cycle. These can only be rejected.",
  "low-balance": "more than your balance. Open one to add funds.",
  invalid: "with an amount that needs fixing.",
  salary: "salary credits. Approve each one to start its cycle.",
};

const ReviewRow = memo(function ReviewRow({ item, selected, onToggle, onOpen }: { item: PendingTransaction; selected: boolean; onToggle: (id: string) => void; onOpen: (item: PendingTransaction) => void }) {
  const { theme } = useTheme();
  const income = item.type === "income";
  const meta = getCategoryMeta(item.category);

  return (
    <View style={[styles.row, { backgroundColor: selected ? theme.primarySoft : theme.card, borderColor: selected ? theme.primary : theme.border }]}>
      <Pressable accessibilityLabel={`Select ${getTransactionTitle(item.description, item.category)}`} accessibilityRole="checkbox" accessibilityState={{ checked: selected }} hitSlop={6} onPress={() => onToggle(item.id)} style={styles.check}>
        <Ionicons color={selected ? theme.primary : theme.subText} name={selected ? "checkmark-circle" : "ellipse-outline"} size={25} />
      </Pressable>
      <Pressable accessibilityHint="Opens details to edit or approve" accessibilityRole="button" onLongPress={() => onToggle(item.id)} onPress={() => onOpen(item)} style={({ pressed }) => [styles.rowBody, pressed && styles.pressed]}>
        <IconTile color={meta.color} icon={meta.icon} size={40} />
        <View style={styles.flex}>
          <Text numberOfLines={2} style={[styles.rowTitle, { color: theme.text }]}>{getTransactionTitle(item.description, item.category)}</Text>
          <Text numberOfLines={1} style={[styles.meta, { color: theme.subText }]}>{item.category || "Other"} · {formatRelativeDay(toDate(item.createdAt as string))}</Text>
        </View>
        <Text style={[styles.amount, { color: income ? theme.primary : theme.text }]}>{income ? "+" : "-"}{formatMoney(Number(item.amount || 0))}</Text>
      </Pressable>
    </View>
  );
});

export default function ReviewScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const layout = useScreenLayout();
  const { approvePendingTransactions, ignorePendingTransactions, loading, pendingTransactions: waiting, refreshPendingTransactions, restorePendingTransactions } = usePendingTransactions();
  const { expenses } = useExpense();
  const bills = usePlanningStore((state) => state.planning.bills);
  // Listed subscriptions and loans first, then the category used before for the same shop or person.
  const pendingTransactions = useMemo(() => {
    const learned = learnCategories(expenses);
    return waiting.map((item) => ({ ...item, category: getListedCategory(item, bills) ?? suggestCategory(item, learned) }));
  }, [bills, expenses, waiting]);
  const celebrate = useCelebration((state) => state.show);
  const [filter, setFilter] = useState<Filter>("all");
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set());
  const [count, setCount] = useState(PAGE_SIZE);
  const [opened, setOpened] = useState<PendingTransaction | null>(null);
  const [confirming, setConfirming] = useState<{ action: "approve" | "reject"; items: PendingTransaction[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState<BulkApprovalResult | null>(null);
  const [undo, setUndo] = useState<PendingTransaction[] | null>(null);

  const visible = useMemo(() => (filter === "all" ? pendingTransactions : pendingTransactions.filter((item) => (item.type || "expense") === filter)), [filter, pendingTransactions]);
  // Ignore selections that were handled elsewhere in the meantime.
  const selected = useMemo(() => visible.filter((item) => selectedIds.has(item.id)), [selectedIds, visible]);
  const totals = getTransactionTotals(selected.length ? selected : visible);
  const allSelected = visible.length > 0 && selected.length === visible.length;
  const targets = selected.length ? selected : visible;

  const toggle = useCallback((id: string) => {
    Haptics.selectionAsync().catch(() => {});
    setSelectedIds((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);
  const renderItem = useCallback(({ item }: { item: PendingTransaction }) => <ReviewRow item={item} onOpen={setOpened} onToggle={toggle} selected={selectedIds.has(item.id)} />, [selectedIds, toggle]);

  const ask = (action: "approve" | "reject", items: PendingTransaction[]) => {
    setError("");
    setSummary(null);
    setConfirming({ action, items });
  };

  const run = async () => {
    if (!confirming || busy) return;
    const { action, items } = confirming;
    setBusy(true);
    setError("");

    try {
      if (action === "approve") {
        const result = await approvePendingTransactions(items);
        setUndo(null);
        if (result.approved > 0) celebrate("saved", `${result.approved} approved`);
        setSummary(result.skipped.length > 0 ? result : null);
      } else {
        await ignorePendingTransactions(items.map((item) => item.id));
        setUndo(items);
      }
      setSelectedIds(new Set());
      setConfirming(null);
    } catch (cause) {
      console.log("Bulk review error:", cause);
      setError("Could not finish. Nothing was lost, so please try again.");
    } finally {
      setBusy(false);
    }
  };

  const restore = async () => {
    if (!undo || busy) return;
    setBusy(true);
    try {
      await restorePendingTransactions(undo);
      setUndo(null);
    } catch (cause) {
      console.log("Undo reject error:", cause);
      setError("Could not undo. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (loading && !refreshing) return <ScreenSkeleton variant="pending" />;

  const reasons = summary ? Object.entries(summary.skipped.reduce<Record<string, number>>((all, item) => ({ ...all, [item.reason]: (all[item.reason] || 0) + 1 }), {})) : [];
  const header = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <IconButton icon="arrow-back" label="Go back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)"))} />
        <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>To review</Text>
        {visible.length > 0 ? (
          <Pressable accessibilityRole="button" hitSlop={10} onPress={() => { Haptics.selectionAsync().catch(() => {}); setSelectedIds(allSelected ? new Set() : new Set(visible.map((item) => item.id))); }}>
            <Text style={[styles.link, { color: theme.primary }]}>{allSelected ? "Clear" : "Select all"}</Text>
          </Pressable>
        ) : null}
      </View>
      <NotificationAccessCard />
      {pendingTransactions.length > 0 ? (
        <>
          <Segmented onChange={(next) => { setFilter(next); setCount(PAGE_SIZE); setSelectedIds(new Set()); }} options={FILTERS} value={filter} />
          <Card style={styles.totals}>
            <View style={styles.flex}>
              <Text style={[styles.meta, { color: theme.subText }]}>Money out · {totals.expenseCount}</Text>
              <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.total, { color: theme.text }]}>{formatMoney(totals.expense)}</Text>
            </View>
            <View style={styles.flex}>
              <Text style={[styles.meta, { color: theme.subText }]}>Money in · {totals.incomeCount}</Text>
              <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.total, { color: theme.primary }]}>{formatMoney(totals.income)}</Text>
            </View>
          </Card>
        </>
      ) : null}
      {error && !confirming ? <Text accessibilityLiveRegion="polite" style={{ color: theme.danger, fontSize: 14 }}>{error}</Text> : null}
      {summary ? (
        <Animated.View entering={FadeInDown.springify().damping(18)} exiting={FadeOut} style={[styles.notice, { backgroundColor: theme.warningSoft }]}>
          <Text style={[styles.rowTitle, { color: theme.text }]}>{summary.approved} approved, {summary.skipped.length} left</Text>
          {reasons.map(([reason, total]) => <Text key={reason} style={[styles.meta, { color: theme.text }]}>{total} {REASONS[reason as keyof typeof REASONS]}</Text>)}
        </Animated.View>
      ) : null}
    </View>
  );

  return (
    <View style={{ backgroundColor: theme.background, flex: 1 }}>
      <FlatList
        contentContainerStyle={[styles.content, layout.contentStyle, { paddingBottom: insets.bottom + 130 }]}
        data={visible.slice(0, count)}
        initialNumToRender={10}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={<EmptyState icon="checkmark-done-outline" text={pendingTransactions.length ? "Nothing of this type is waiting." : "New bank messages will wait here for your approval."} title="All caught up" />}
        ListFooterComponent={visible.length > count ? <ActivityIndicator color={theme.primary} style={{ paddingVertical: 20 }} /> : null}
        ListHeaderComponent={header}
        maxToRenderPerBatch={8}
        onEndReached={() => { if (visible.length > count) setCount(count + PAGE_SIZE); }}
        onEndReachedThreshold={0.6}
        onRefresh={async () => {
          setRefreshing(true);
          try { await refreshPendingTransactions(); } catch (cause) { console.log("Review refresh error:", cause); } finally { setRefreshing(false); }
        }}
        refreshing={refreshing}
        renderItem={renderItem}
        showsVerticalScrollIndicator={false}
        windowSize={7}
      />

      {undo ? (
        <Animated.View entering={SlideInDown.springify().damping(20)} exiting={FadeOut} style={[styles.undo, { backgroundColor: theme.text, bottom: insets.bottom + (visible.length > 0 ? 104 : 24) }]}>
          <Text accessibilityLiveRegion="polite" style={[styles.flex, styles.link, { color: theme.background }]}>{plural(undo.length)} rejected</Text>
          <Pressable accessibilityRole="button" disabled={busy} hitSlop={10} onPress={() => { void restore(); }}><Text style={[styles.link, { color: theme.background, textDecorationLine: "underline" }]}>Undo</Text></Pressable>
          <Pressable accessibilityLabel="Dismiss" accessibilityRole="button" hitSlop={10} onPress={() => setUndo(null)}><Ionicons color={theme.background} name="close" size={19} /></Pressable>
        </Animated.View>
      ) : null}

      {visible.length > 0 ? (
        <Animated.View entering={SlideInDown.springify().damping(22)} style={[styles.bar, { backgroundColor: theme.card, borderTopColor: theme.border, paddingBottom: insets.bottom + 14 }]}>
          <View style={styles.barInner}>
            <Button label={selected.length ? `Reject ${selected.length}` : "Reject all"} onPress={() => ask("reject", targets)} style={styles.flex} tone="danger" />
            <Button label={selected.length ? `Approve ${selected.length}` : "Approve all"} onPress={() => ask("approve", targets)} style={styles.flex} />
          </View>
        </Animated.View>
      ) : null}

      <ReviewDetails item={opened} onClose={() => setOpened(null)} onReject={(item) => { setOpened(null); ask("reject", [item]); }} />
      <Sheet onClose={() => { if (!busy) setConfirming(null); }} title={confirming ? `${confirming.action === "approve" ? "Approve" : "Reject"} ${plural(confirming.items.length)}?` : ""} visible={Boolean(confirming)}>
        {confirming ? <ConfirmTotals items={confirming.items} /> : null}
        <Text style={{ color: theme.subText, fontSize: 15, lineHeight: 22 }}>
          {confirming?.action === "approve" ? "They'll be added to your transactions. Salary credits, finished cycles and amounts above your balance stay here for you to check." : "They'll be removed from this list. You can undo this right after."}
        </Text>
        {error ? <Text accessibilityLiveRegion="polite" style={{ color: theme.danger, fontSize: 14 }}>{error}</Text> : null}
        <View style={styles.barInner}>
          <Button disabled={busy} label="Cancel" onPress={() => setConfirming(null)} style={styles.flex} tone="soft" />
          <Button label={confirming?.action === "approve" ? "Approve" : "Reject"} loading={busy} onPress={() => { void run(); }} style={styles.flex} tone={confirming?.action === "approve" ? "primary" : "danger"} />
        </View>
      </Sheet>
    </View>
  );
}

function ConfirmTotals({ items }: { items: PendingTransaction[] }) {
  const { theme } = useTheme();
  const totals = getTransactionTotals(items);

  return (
    <View style={[styles.totals, { backgroundColor: theme.background, borderRadius: 18, padding: 16 }]}>
      <View style={styles.flex}><Text style={[styles.meta, { color: theme.subText }]}>Money out</Text><Text style={[styles.total, { color: theme.text }]}>{formatMoney(totals.expense)}</Text></View>
      <View style={styles.flex}><Text style={[styles.meta, { color: theme.subText }]}>Money in</Text><Text style={[styles.total, { color: theme.primary }]}>{formatMoney(totals.income)}</Text></View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  content: { alignSelf: "center", maxWidth: 720, width: "100%" },
  header: { gap: 16, marginBottom: 14 },
  titleRow: { alignItems: "center", flexDirection: "row", gap: 14 },
  title: { flex: 1, fontSize: 28, fontWeight: "800", letterSpacing: -0.8 },
  link: { fontSize: 15, fontWeight: "800" },
  totals: { flexDirection: "row", gap: 16 },
  total: { fontSize: 20, fontVariant: ["tabular-nums"], fontWeight: "800", marginTop: 4 },
  meta: { fontSize: 13, fontWeight: "600", lineHeight: 19 },
  notice: { borderRadius: 18, gap: 4, padding: 16 },
  row: { alignItems: "center", borderRadius: 20, borderWidth: 1, flexDirection: "row", marginBottom: 9 },
  check: { alignItems: "center", alignSelf: "stretch", justifyContent: "center", paddingLeft: 13, paddingRight: 9 },
  rowBody: { alignItems: "center", flex: 1, flexDirection: "row", gap: 11, minHeight: 72, minWidth: 0, paddingRight: 14, paddingVertical: 11 },
  pressed: { opacity: 0.6 },
  rowTitle: { fontSize: 14, fontWeight: "700", lineHeight: 19 },
  amount: { fontSize: 15, fontVariant: ["tabular-nums"], fontWeight: "800" },
  bar: { borderTopWidth: 1, bottom: 0, left: 0, paddingHorizontal: 20, paddingTop: 14, position: "absolute", right: 0 },
  barInner: { alignSelf: "center", flexDirection: "row", gap: 12, maxWidth: 680, width: "100%" },
  undo: { alignItems: "center", alignSelf: "center", borderRadius: 18, flexDirection: "row", gap: 18, left: 20, paddingHorizontal: 18, paddingVertical: 15, position: "absolute", right: 20 },
});
