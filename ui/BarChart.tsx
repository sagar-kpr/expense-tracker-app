import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { FadeIn, interpolateColor, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { useTheme } from "@/context/ThemeContext";
import { motion } from "@/theme";
import { formatCompactMoney, formatMoney } from "@/utils/money";

export type Bar = { key: string; label: string; value: number; highlighted?: boolean };
const TRACK_HEIGHT = 128;

function BarItem({ bar, share, index, active, hidden }: { bar: Bar; share: number; index: number; active: boolean; hidden?: boolean }) {
  const { theme } = useTheme();
  const grow = useSharedValue(0);
  const focus = useSharedValue(active ? 1 : 0);

  useEffect(() => {
    grow.value = withDelay(index * motion.stagger, withSpring(share, motion.settle));
  }, [grow, index, share]);
  useEffect(() => {
    focus.value = withTiming(active ? 1 : 0, { duration: 180 });
  }, [active, focus]);

  // Moving a full-height bar avoids recalculating the layout on every frame.
  const style = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(focus.value, [0, 1], [theme.elevated, theme.primary]),
    transform: [{ translateY: TRACK_HEIGHT * (1 - Math.min(Math.max(grow.value, 0.03), 1)) }],
  }));

  return (
    <View accessible accessibilityLabel={`${bar.label}: ${hidden ? "amount hidden" : formatMoney(bar.value)}`} style={styles.item}>
      <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={[styles.value, { color: active ? theme.text : theme.subText }]}>
        {hidden ? "••" : bar.value > 0 ? formatCompactMoney(bar.value).replace("₹", "") : "\u00A0"}
      </Text>
      <View style={styles.track}><Animated.View style={[styles.bar, style]} /></View>
      <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={[styles.label, { color: active ? theme.text : theme.subText }]}>{bar.label}</Text>
    </View>
  );
}

/** Tap a bar, or slide across the chart, to read each amount. */
export default function BarChart({ bars, hidden }: { bars: Bar[]; hidden?: boolean }) {
  const { theme } = useTheme();
  const [selected, setSelected] = useState<string | null>(null);
  const width = useSharedValue(1);
  const last = useSharedValue(-1);
  const count = bars.length;
  const max = Math.max(...bars.map((bar) => bar.value), 1);
  const activeBar = bars.find((bar) => bar.key === selected) || bars.find((bar) => bar.highlighted);

  const select = (index: number) => {
    setSelected(bars[index]?.key ?? null);
    Haptics.selectionAsync().catch(() => {});
  };
  const pick = (x: number) => {
    "worklet";
    const index = Math.min(Math.max(Math.floor((x / width.value) * count), 0), count - 1);
    if (index !== last.value) {
      last.value = index;
      scheduleOnRN(select, index);
    }
  };
  const pan = Gesture.Pan()
    .activeOffsetX([-8, 8])
    .failOffsetY([-12, 12])
    .onStart((event) => pick(event.x))
    .onUpdate((event) => pick(event.x));
  const tap = Gesture.Tap().onEnd((event) => pick(event.x));

  return (
    <View>
      <View accessibilityLiveRegion="polite" style={styles.readout}>
        {activeBar ? (
          <Animated.View key={activeBar.key} entering={FadeIn.duration(160)} style={styles.readoutRow}>
            <Text style={[styles.readoutLabel, { color: theme.subText }]}>{activeBar.label}</Text>
            <Text style={[styles.readoutValue, { color: theme.text }]}>{hidden ? "₹ ••••" : formatMoney(activeBar.value)}</Text>
          </Animated.View>
        ) : null}
      </View>
      <GestureDetector gesture={Gesture.Exclusive(pan, tap)}>
        <View onLayout={(event) => { width.value = event.nativeEvent.layout.width; }} style={styles.row}>
          {bars.map((bar, index) => <BarItem key={bar.key} active={bar.key === activeBar?.key} bar={bar} hidden={hidden} index={index} share={bar.value / max} />)}
        </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  readout: { marginBottom: 14, minHeight: 28 },
  readoutRow: { alignItems: "baseline", flexDirection: "row", gap: 8 },
  readoutLabel: { fontSize: 14, fontWeight: "700" },
  readoutValue: { fontSize: 20, fontVariant: ["tabular-nums"], fontWeight: "800" },
  row: { flexDirection: "row", gap: 8 },
  item: { alignItems: "center", flex: 1, minWidth: 0 },
  track: { borderRadius: 10, height: TRACK_HEIGHT, overflow: "hidden", width: "100%" },
  bar: { borderRadius: 10, height: TRACK_HEIGHT, width: "100%" },
  value: { fontSize: 11, fontVariant: ["tabular-nums"], fontWeight: "700", marginBottom: 6 },
  label: { fontSize: 11, fontWeight: "600", marginTop: 8 },
});
