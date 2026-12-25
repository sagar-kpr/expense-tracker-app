import { Ionicons } from "@expo/vector-icons";
import { memo, type ReactNode, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import ReanimatedSwipeable from "react-native-gesture-handler/ReanimatedSwipeable";
import Animated, { Extrapolation, interpolate, type SharedValue, useAnimatedStyle } from "react-native-reanimated";

import { getCategoryMeta } from "@/components/categoryMeta";
import { useTheme } from "@/context/ThemeContext";
import type { ExpenseRecord } from "@/repositories/expenseRepository";
import { getTransactionTitle } from "@/services/transactionTitle";
import { useTransactionSheet } from "@/store/useTransactionSheet";
import { IconTile, PressableScale } from "@/ui";
import { formatRelativeDay, toDate } from "@/utils/dates";
import { formatMoney } from "@/utils/money";

type SwipeActionProps = { label: string; icon: "trash" | "pencil"; color: string; background: string; progress: SharedValue<number>; onPress: () => void };

function SwipeAction({ label, icon, color, background, progress, onPress }: SwipeActionProps) {
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.6, 1], [0, 0.7, 1], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(progress.value, [0, 1], [0.6, 1], Extrapolation.CLAMP) }],
  }));

  return (
    <Animated.View style={[styles.action, style]}>
      <PressableScale accessibilityLabel={label} onPress={onPress} style={[styles.actionButton, { backgroundColor: background }]}>
        <Ionicons color={color} name={icon} size={20} />
        <Text style={[styles.actionText, { color }]}>{label}</Text>
      </PressableScale>
    </Animated.View>
  );
}

function SwipeableRow({ item, onDelete, children }: { item: ExpenseRecord; onDelete: (item: ExpenseRecord) => void; children: (canPress: () => boolean) => ReactNode }) {
  const { theme } = useTheme();
  const edit = useTransactionSheet((state) => state.open);
  // The end of a drag must not count as a tap.
  const swipedAt = useRef(0);
  // Actions exist only while a row is swiped: lighter lists, no hidden buttons.
  const [swiping, setSwiping] = useState(false);
  const markSwipe = () => {
    swipedAt.current = Date.now();
  };

  return (
    <ReanimatedSwipeable
      friction={1.6}
      onSwipeableClose={() => setSwiping(false)}
      onSwipeableCloseStartDrag={markSwipe}
      onSwipeableOpenStartDrag={() => { markSwipe(); setSwiping(true); }}
      onSwipeableWillClose={markSwipe}
      onSwipeableWillOpen={markSwipe}
      overshootFriction={8}
      renderRightActions={(progress, _translation, methods) => (
        <View style={styles.actions}>
          {swiping ? (
            <>
              <SwipeAction background={theme.primarySoft} color={theme.primary} icon="pencil" label="Edit" onPress={() => { methods.close(); edit(item); }} progress={progress} />
              <SwipeAction background={theme.dangerSoft} color={theme.danger} icon="trash" label="Delete" onPress={() => { methods.close(); onDelete(item); }} progress={progress} />
            </>
          ) : null}
        </View>
      )}
      rightThreshold={36}
    >
      {children(() => Date.now() - swipedAt.current > 350)}
    </ReanimatedSwipeable>
  );
}

type Props = { item: ExpenseRecord; title?: string; hidden?: boolean; showDate?: boolean; onPress: (item: ExpenseRecord) => void; onDelete: (item: ExpenseRecord) => void };

/** Swipe left for Edit and Delete on phones. Tapping the row offers the same actions everywhere. */
function TransactionRow({ item, title, hidden, showDate = true, onPress, onDelete }: Props) {
  const { theme } = useTheme();
  const income = item.type === "income";
  const category = item.category || "Other";
  const meta = getCategoryMeta(category);
  const date = toDate(item.createdAt);
  const time = showDate ? formatRelativeDay(date) : date?.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) || "Unknown time";
  const row = (canPress: () => boolean) => (
    <Pressable accessibilityHint="Opens transaction details" accessibilityRole="button" onPress={() => { if (canPress()) onPress(item); }} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <IconTile color={meta.color} icon={meta.icon} />
      <View style={styles.text}>
        <Text numberOfLines={1} style={[styles.title, { color: theme.text }]}>{title || getTransactionTitle(item.description, category)}</Text>
        <Text numberOfLines={1} style={[styles.meta, { color: theme.subText }]}>{category} · {time}</Text>
      </View>
      <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.amount, { color: income ? theme.primary : theme.text }]}>
        {hidden ? "₹ ••••" : `${income ? "+" : "-"}${formatMoney(Number(item.amount || 0))}`}
      </Text>
    </Pressable>
  );

  // Browsers have no swipe habit, and the wrapper is costly in long lists.
  return Platform.OS === "web" ? row(() => true) : <SwipeableRow item={item} onDelete={onDelete}>{row}</SwipeableRow>;
}

export default memo(TransactionRow);

const styles = StyleSheet.create({
  actions: { flexDirection: "row", width: 164 },
  action: { flex: 1, justifyContent: "center", paddingLeft: 8 },
  actionButton: { alignItems: "center", borderRadius: 16, gap: 3, justifyContent: "center", minHeight: 54 },
  actionText: { fontSize: 12, fontWeight: "800" },
  row: { alignItems: "center", flexDirection: "row", gap: 13, minHeight: 64, paddingVertical: 8 },
  pressed: { opacity: 0.6 },
  text: { flex: 1, gap: 3, minWidth: 0 },
  title: { fontSize: 15, fontWeight: "700" },
  meta: { fontSize: 13 },
  amount: { fontSize: 15, fontVariant: ["tabular-nums"], fontWeight: "800", maxWidth: "38%", textAlign: "right" },
});
