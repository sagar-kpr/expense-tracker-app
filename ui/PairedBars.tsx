import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from "react-native-reanimated";

import { useTheme } from "@/context/ThemeContext";
import { motion } from "@/theme";
import { formatMoney } from "@/utils/money";

export type Pair = { key: string; label: string; income: number; expense: number };
const TRACK_HEIGHT = 132;

function PairBar({ share, delay, color }: { share: number; delay: number; color: string }) {
  const grow = useSharedValue(0);

  useEffect(() => {
    grow.value = withDelay(delay, withSpring(share, motion.settle));
  }, [delay, grow, share]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateY: TRACK_HEIGHT * (1 - Math.min(Math.max(grow.value, 0.02), 1)) }] }));

  return <View style={styles.track}><Animated.View style={[styles.bar, { backgroundColor: color }, style]} /></View>;
}

/** Income beside expense for each month. Tap a month to read its profit. */
export default function PairedBars({ pairs, selectedKey, hidden }: { pairs: Pair[]; selectedKey: string; hidden?: boolean }) {
  const { theme } = useTheme();
  const [picked, setPicked] = useState<{ from: string; key: string }>({ from: selectedKey, key: selectedKey });
  // Follow the month chosen above until the user taps another one here.
  const activeKey = picked.from === selectedKey ? picked.key : selectedKey;
  const active = pairs.find((pair) => pair.key === activeKey) || pairs[pairs.length - 1];
  const max = Math.max(...pairs.flatMap((pair) => [pair.income, pair.expense]), 1);
  const profit = active.income - active.expense;
  const money = (value: number) => (hidden ? "₹ ••••" : formatMoney(value));

  return (
    <View style={styles.root}>
      <View accessibilityLiveRegion="polite">
        <Text style={[styles.caption, { color: theme.subText }]}>{active.label} · {profit < 0 ? "Loss" : "Profit"}</Text>
        <Text style={[styles.profit, { color: profit < 0 ? theme.danger : theme.primary }]}>{money(Math.abs(profit))}</Text>
      </View>
      <View style={styles.legend}>
        {([["Income", active.income, theme.primary], ["Expense", active.expense, theme.warning]] as const).map(([label, value, color]) => (
          <View key={label} style={styles.legendItem}>
            <View style={[styles.swatch, { backgroundColor: color }]} />
            <Text style={[styles.caption, { color: theme.subText }]}>{label} <Text style={{ color: theme.text }}>{money(value)}</Text></Text>
          </View>
        ))}
      </View>
      <View style={styles.row}>
        {pairs.map((pair, index) => (
          <Pressable
            key={pair.key}
            accessibilityLabel={`${pair.label}: income ${money(pair.income)}, expense ${money(pair.expense)}`}
            accessibilityRole="button"
            accessibilityState={{ selected: pair.key === active.key }}
            onPress={() => { Haptics.selectionAsync().catch(() => {}); setPicked({ from: selectedKey, key: pair.key }); }}
            style={[styles.month, { backgroundColor: pair.key === active.key ? theme.elevated : "transparent" }]}
          >
            <View style={styles.pair}>
              <PairBar color={theme.primary} delay={index * motion.stagger} share={pair.income / max} />
              <PairBar color={theme.warning} delay={index * motion.stagger + 60} share={pair.expense / max} />
            </View>
            <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={[styles.label, { color: pair.key === active.key ? theme.text : theme.subText }]}>{pair.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 14 },
  caption: { fontSize: 13, fontVariant: ["tabular-nums"], fontWeight: "700" },
  profit: { fontSize: 27, fontVariant: ["tabular-nums"], fontWeight: "800", letterSpacing: -0.8 },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: 16, rowGap: 6 },
  legendItem: { alignItems: "center", flexDirection: "row", gap: 7 },
  swatch: { borderRadius: 4, height: 10, width: 10 },
  row: { flexDirection: "row", gap: 2 },
  month: { alignItems: "center", borderRadius: 14, flex: 1, gap: 8, minWidth: 0, paddingHorizontal: 4, paddingVertical: 8 },
  pair: { flexDirection: "row", gap: 3, width: "100%" },
  track: { borderRadius: 7, flex: 1, height: TRACK_HEIGHT, overflow: "hidden" },
  bar: { borderRadius: 7, height: TRACK_HEIGHT },
  label: { fontSize: 11, fontWeight: "700" },
});
