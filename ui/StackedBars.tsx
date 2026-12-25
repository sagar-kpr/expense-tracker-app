import * as Haptics from "expo-haptics";
import { useEffect } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from "react-native-reanimated";

import { useTheme } from "@/context/ThemeContext";
import { motion } from "@/theme";

export type Stack = { key: string; label: string; accessibilityLabel: string; values: number[] };
const HEIGHT = 128;

function Column({ values, colors, max, delay }: { values: number[]; colors: readonly string[]; max: number; delay: number }) {
  const grow = useSharedValue(0);
  const total = values.reduce((sum, value) => sum + value, 0);

  useEffect(() => {
    grow.value = withDelay(delay, withSpring(1, motion.settle));
  }, [delay, grow]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateY: HEIGHT * (1 - Math.min(grow.value, 1)) }] }));

  return (
    <View style={styles.track}>
      <Animated.View style={[styles.column, style]}>
        {total === 0 ? null : values.map((value, index) => (value > 0 ? <View key={colors[index]} style={{ backgroundColor: colors[index], height: Math.max((value / max) * (HEIGHT - 2), 3) }} /> : null)).reverse()}
      </Animated.View>
    </View>
  );
}

/** Parts of a monthly total, stacked. Tap a month to select it. */
export default function StackedBars({ stacks, colors, selectedKey, onSelect }: { stacks: Stack[]; colors: readonly string[]; selectedKey: string; onSelect: (key: string) => void }) {
  const { theme } = useTheme();
  const max = Math.max(...stacks.map((stack) => stack.values.reduce((sum, value) => sum + value, 0)), 1);

  return (
    <View style={styles.row}>
      {stacks.map((stack, index) => (
        <Pressable
          key={stack.key}
          accessibilityLabel={stack.accessibilityLabel}
          accessibilityRole="button"
          accessibilityState={{ selected: stack.key === selectedKey }}
          onPress={() => { Haptics.selectionAsync().catch(() => {}); onSelect(stack.key); }}
          style={[styles.month, { backgroundColor: stack.key === selectedKey ? theme.elevated : "transparent" }]}
        >
          <Column colors={colors} delay={index * motion.stagger} max={max} values={stack.values} />
          <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={[styles.label, { color: stack.key === selectedKey ? theme.text : theme.subText }]}>{stack.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 2 },
  month: { alignItems: "center", borderRadius: 14, flex: 1, gap: 8, minWidth: 0, paddingVertical: 8 },
  track: { borderTopLeftRadius: 5, borderTopRightRadius: 5, height: HEIGHT, maxWidth: 26, overflow: "hidden", width: "62%" },
  column: { borderTopLeftRadius: 5, borderTopRightRadius: 5, gap: 2, height: HEIGHT, justifyContent: "flex-end", overflow: "hidden" },
  label: { fontSize: 11, fontWeight: "700" },
});
