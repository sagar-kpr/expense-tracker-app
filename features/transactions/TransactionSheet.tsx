import BottomSheet, { BottomSheetBackdrop, type BottomSheetBackdropProps, BottomSheetScrollView, type BottomSheetScrollViewMethods, BottomSheetTextInput } from "@gorhom/bottom-sheet";
import * as Haptics from "expo-haptics";
import { useCallback, useRef, useState } from "react";
import { Keyboard, Platform, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown, FadeOut, LinearTransition, useAnimatedStyle, useSharedValue, withSequence, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { getCategoryMeta } from "@/components/categoryMeta";
import { useAuth } from "@/context/AuthContext";
import { useExpense } from "@/context/ExpenseContext";
import { useTheme } from "@/context/ThemeContext";
import { EXPENSE_CATEGORIES, getIncomeCategories } from "@/features/transactions/categories";
import type { ExpenseRecord } from "@/repositories/expenseRepository";
import { useCelebration } from "@/store/useCelebration";
import { useTransactionSheet } from "@/store/useTransactionSheet";
import { radius } from "@/theme";
import { Button, Chip, IconButton, Segmented } from "@/ui";
import { formatMoney } from "@/utils/money";

const MAX_AMOUNT = 10_000_000;

type TransactionType = "income" | "expense";

/** Adds separators while typing without changing the decimals. */
const formatTyped = (value: string) => {
  const [whole, decimals] = value.split(".");
  const rest = whole.slice(0, -3);
  const grouped = rest ? `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${whole.slice(-3)}` : whole;

  return decimals === undefined ? grouped : `${grouped}.${decimals}`;
};

/** Mounted only while open, so a resize or rotation cannot reveal a closed sheet. */
export default function TransactionSheet() {
  const { visible, editing, close } = useTransactionSheet();

  return visible ? <TransactionForm key={editing?.id || "new"} editing={editing} onClosed={close} /> : null;
}

function TransactionForm({ editing, onClosed }: { editing: ExpenseRecord | null; onClosed: () => void }) {
  const { theme } = useTheme();
  const { userData } = useAuth();
  const { addExpense, addExpenseWithFunds, updateExpense } = useExpense();
  const celebrate = useCelebration((state) => state.show);
  const insets = useSafeAreaInsets();
  const sheetRef = useRef<BottomSheet>(null);
  const scrollRef = useRef<BottomSheetScrollViewMethods>(null);
  const [amount, setAmount] = useState(editing ? String(editing.amount) : "");
  const [description, setDescription] = useState(editing?.description || "");
  const [type, setType] = useState<TransactionType>(editing?.type || "expense");
  const [category, setCategory] = useState(editing ? editing.category || "Other" : "Food");
  const [day, setDay] = useState<"today" | "yesterday">("today");
  const [error, setError] = useState("");
  const [shortfall, setShortfall] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const shake = useSharedValue(0);
  const isSalary = userData?.type !== "self-employed";
  const base = type === "expense" ? EXPENSE_CATEGORIES : getIncomeCategories(isSalary);
  // Keep a detected category, such as Refund, available while editing.
  const categories = base.includes(category) ? base : [category, ...base];

  const close = () => {
    Keyboard.dismiss();
    sheetRef.current?.close();
  };

  const amountStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));

  const fail = (message: string) => {
    setError(message);
    shake.value = withSequence(withTiming(-8, { duration: 50 }), withTiming(8, { duration: 80 }), withTiming(-5, { duration: 70 }), withTiming(0, { duration: 60 }));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  };

  const changeAmount = (text: string) => {
    const next = text.replace(/,/g, "");

    if (/^\d*(?:\.\d{0,2})?$/.test(next) && Number(next || 0) <= MAX_AMOUNT) {
      setAmount(next);
      setError("");
      setShortfall(null);
    }
  };

  const save = async (withFunds?: number) => {
    if (saving) return;

    if (!(Number(amount) > 0)) {
      fail("Enter an amount greater than zero.");
      return;
    }

    setSaving(true);
    setError("");
    Keyboard.dismiss();

    try {
      const date = new Date();
      if (day === "yesterday") date.setDate(date.getDate() - 1);

      const result = editing
        ? await updateExpense(editing, { amount: Number(amount), category, description: description.trim() })
        : withFunds
          ? await addExpenseWithFunds({ amount, category, description: description.trim(), additionalFunds: String(withFunds) })
          : await addExpense(amount, description.trim(), category, type, date);

      if (result.status === "insufficient-funds") {
        setShortfall(result.shortfall);
        setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
        return;
      }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      celebrate("saved", editing ? "Changes saved" : type === "income" ? "Money added" : "Expense added");
      close();
    } catch (cause) {
      console.log("Save transaction error:", cause);
      fail(cause instanceof Error && /read-only/.test(cause.message) ? "That date belongs to a completed salary cycle, so it can't be changed." : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.5} />,
    [],
  );
  const amountSize = amount.length > 7 ? 42 : 56;
  const canAddFunds = isSalary && !editing && day === "today";

  return (
    <BottomSheet
      ref={sheetRef}
      android_keyboardInputMode="adjustResize"
      backdropComponent={renderBackdrop}
      backgroundStyle={{ backgroundColor: theme.card, borderRadius: radius.xl }}
      enableDynamicSizing={false}
      enablePanDownToClose
      handleIndicatorStyle={{ backgroundColor: theme.border, width: 44 }}
      index={0}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      onClose={onClosed}
      snapPoints={["90%"]}
    >
      <BottomSheetScrollView ref={scrollRef} contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 28 }]} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>{editing ? "Edit transaction" : "New transaction"}</Text>
          <IconButton icon="close" label="Close" onPress={close} />
        </View>

        {!editing ? (
          <Segmented
            onChange={(next) => {
              setType(next);
              setCategory(next === "expense" ? "Food" : getIncomeCategories(isSalary)[0]);
              setShortfall(null);
            }}
            options={[{ value: "expense", label: "Expense" }, { value: "income", label: isSalary ? "Add funds" : "Income" }] as const}
            value={type}
          />
        ) : null}

        <Animated.View style={[styles.amountRow, amountStyle]}>
          <Text style={[styles.rupee, { color: theme.subText }]}>₹</Text>
          <BottomSheetTextInput
            accessibilityLabel="Amount in rupees"
            keyboardType="decimal-pad"
            maxFontSizeMultiplier={1.2}
            onChangeText={changeAmount}
            placeholder="0"
            placeholderTextColor={theme.subText}
            selectionColor={theme.primary}
            style={[styles.amount, webNoOutline, { color: theme.text, fontSize: amountSize, width: Math.max(formatTyped(amount).length, 1) * amountSize * 0.6 + 16 }]}
            value={formatTyped(amount)}
          />
        </Animated.View>

        <View style={styles.wrapCentered}>
          {[50, 100, 500, 1000].map((value) => (
            <Chip key={value} label={`+${value}`} onPress={() => changeAmount(String(Math.round((Number(amount || 0) + value) * 100) / 100))} />
          ))}
        </View>

        <View style={styles.group}>
          <Text style={[styles.label, { color: theme.subText }]}>Category</Text>
          <View style={styles.wrap}>
            {categories.map((item) => (
              <Animated.View key={item} entering={FadeInDown.duration(220)} layout={LinearTransition.springify().damping(20)}>
                <Chip icon={getCategoryMeta(item).icon} label={item} onPress={() => setCategory(item)} selected={item === category} />
              </Animated.View>
            ))}
          </View>
        </View>

        {!editing ? (
          <View style={styles.group}>
            <Text style={[styles.label, { color: theme.subText }]}>When</Text>
            <View style={styles.wrap}>
              <Chip label="Today" onPress={() => setDay("today")} selected={day === "today"} />
              <Chip label="Yesterday" onPress={() => { setDay("yesterday"); setShortfall(null); }} selected={day === "yesterday"} />
            </View>
          </View>
        ) : null}

        <BottomSheetTextInput
          accessibilityLabel={type === "income" && !isSalary ? "Client name" : "Note"}
          maxLength={200}
          onChangeText={setDescription}
          placeholder={type === "income" && !isSalary ? "Who paid you?" : "Add a note (optional)"}
          placeholderTextColor={theme.subText}
          returnKeyType="done"
          style={[styles.note, { backgroundColor: theme.background, borderColor: theme.border, color: theme.text }]}
          value={description}
        />

        {error ? <Animated.Text accessibilityLiveRegion="polite" entering={FadeInDown} exiting={FadeOut} style={[styles.message, { color: theme.danger }]}>{error}</Animated.Text> : null}

        {shortfall !== null ? (
          <Animated.View entering={FadeInDown.springify().damping(18)} exiting={FadeOut} style={[styles.notice, { backgroundColor: theme.warningSoft }]}>
            <Text style={[styles.message, { color: theme.text }]}>
              This is {formatMoney(shortfall)} more than your balance.{canAddFunds ? " Did you get extra money?" : " Add funds first, or lower the amount."}
            </Text>
            {canAddFunds ? <Button label={`Add ${formatMoney(shortfall)} and save`} loading={saving} onPress={() => save(shortfall)} /> : null}
          </Animated.View>
        ) : null}

        {shortfall === null ? <Button disabled={!amount} icon="checkmark" label={editing ? "Save changes" : type === "income" ? "Add money" : "Add expense"} loading={saving} onPress={() => save()} /> : null}
      </BottomSheetScrollView>
    </BottomSheet>
  );
}

// The large caret already shows focus in the amount field.
const webNoOutline = Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null;

const styles = StyleSheet.create({
  content: { alignSelf: "center", gap: 22, maxWidth: 640, paddingHorizontal: 22, width: "100%" },
  header: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  title: { fontSize: 23, fontWeight: "800", letterSpacing: -0.5 },
  amountRow: { alignItems: "center", flexDirection: "row", gap: 6, justifyContent: "center" },
  rupee: { fontSize: 30, fontWeight: "700" },
  amount: { fontVariant: ["tabular-nums"], fontWeight: "800", letterSpacing: -1.5, maxWidth: "88%", minHeight: 72, padding: 0 },
  group: { gap: 11 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  wrapCentered: { flexDirection: "row", flexWrap: "wrap", gap: 9, justifyContent: "center" },
  label: { fontSize: 14, fontWeight: "700" },
  note: { borderRadius: radius.md, borderWidth: 1, fontSize: 16, minHeight: 54, paddingHorizontal: 16 },
  message: { fontSize: 14, fontWeight: "600", lineHeight: 21 },
  notice: { borderRadius: radius.md, gap: 14, padding: 16 },
});
