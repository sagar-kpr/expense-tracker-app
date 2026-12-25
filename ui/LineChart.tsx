import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { Easing, useAnimatedProps, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { useTheme } from "@/context/ThemeContext";
import { formatMoney } from "@/utils/money";

const AnimatedPath = Animated.createAnimatedComponent(Path);
const HEIGHT = 170;
const INSET = 8;

type Props = {
  current: number[];
  previous: number[];
  currentLabel: string;
  previousLabel: string;
  /** Full length of the current period, including days still to come. */
  days: number;
  /** Text for a position on the horizontal axis. */
  dayLabel: (index: number) => string;
  hidden?: boolean;
};

/** Compares two running totals. Touch and slide to read any day. */
export default function LineChart({ current, previous, currentLabel, previousLabel, days, dayLabel, hidden }: Props) {
  const { theme } = useTheme();
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const reveal = useSharedValue(0);
  const fade = useSharedValue(0);
  const last = useSharedValue(-1);
  const count = Math.max(days, current.length, previous.length, 2);
  const max = Math.max(...current, ...previous, 1);
  const x = (index: number) => INSET + (index / (count - 1)) * Math.max(width - INSET * 2, 0);
  const y = (value: number) => HEIGHT - INSET - (value / max) * (HEIGHT - INSET * 2);
  const toPath = (values: number[]) => values.map((value, index) => `${index ? "L" : "M"}${x(index).toFixed(1)} ${y(value).toFixed(1)}`).join(" ");
  const length = current.reduce((sum, value, index) => (index ? sum + Math.hypot(x(index) - x(index - 1), y(value) - y(current[index - 1])) : 0), 0) + 1;
  const line = toPath(current);
  const area = `${line} L${x(current.length - 1).toFixed(1)} ${HEIGHT} L${x(0)} ${HEIGHT} Z`;
  const active = Math.min(selected ?? current.length - 1, count - 1);
  const signature = `${count}:${current.join()}`;

  useEffect(() => {
    if (!width) return;
    reveal.value = 0;
    fade.value = 0;
    reveal.value = withTiming(1, { duration: 1000, easing: Easing.inOut(Easing.cubic) });
    fade.value = withDelay(500, withTiming(1, { duration: 500 }));
  }, [fade, reveal, signature, width]);

  const lineProps = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - reveal.value) }));
  const areaProps = useAnimatedProps(() => ({ fillOpacity: fade.value }));
  const select = (index: number) => {
    setSelected(index);
    Haptics.selectionAsync().catch(() => {});
  };
  const pick = (position: number) => {
    "worklet";
    const index = Math.min(Math.max(Math.round(((position - INSET) / Math.max(width - INSET * 2, 1)) * (count - 1)), 0), count - 1);
    if (index !== last.value) {
      last.value = index;
      scheduleOnRN(select, index);
    }
  };
  const pan = Gesture.Pan().activeOffsetX([-6, 6]).failOffsetY([-12, 12]).onStart((event) => pick(event.x)).onUpdate((event) => pick(event.x));
  const tap = Gesture.Tap().onEnd((event) => pick(event.x));
  const amount = (value: number | undefined) => (value === undefined ? "—" : hidden ? "₹ ••••" : formatMoney(value));

  return (
    <View>
      <View accessibilityLiveRegion="polite" style={styles.readout}>
        <Text style={[styles.day, { color: theme.subText }]}>{dayLabel(active)}</Text>
        <View style={styles.legend}>
          {([[currentLabel, current[active], theme.primary], [previousLabel, previous[active], theme.subText]] as const).map(([label, value, color], index) => (
            <View key={label} style={styles.legendItem}>
              <View style={styles.legendLabel}>
                <View style={[styles.swatch, { backgroundColor: color, opacity: index ? 0.6 : 1 }]} />
                <Text numberOfLines={1} style={[styles.label, { color: theme.subText }]}>{label}</Text>
              </View>
              <Text style={[styles.value, { color: index ? theme.subText : theme.text }]}>{amount(value)}</Text>
            </View>
          ))}
        </View>
      </View>
      <GestureDetector gesture={Gesture.Exclusive(pan, tap)}>
        <View accessible accessibilityLabel={`Spending by day. ${dayLabel(active)}: ${currentLabel} ${amount(current[active])}, ${previousLabel} ${amount(previous[active])}`} accessibilityRole="image" onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ height: HEIGHT }}>
          {width > 0 ? (
            <Svg height={HEIGHT} width={width}>
              <Defs>
                <LinearGradient id="trendFill" x1="0" x2="0" y1="0" y2="1">
                  <Stop offset="0" stopColor={theme.primary} stopOpacity={0.24} />
                  <Stop offset="1" stopColor={theme.primary} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              {[0.25, 0.5, 0.75].map((level) => <Line key={level} stroke={theme.border} strokeWidth={1} x1={INSET} x2={width - INSET} y1={y(max * level)} y2={y(max * level)} />)}
              {previous.length > 1 ? <Path d={toPath(previous)} fill="none" stroke={theme.subText} strokeDasharray={[5, 5]} strokeOpacity={0.6} strokeWidth={2} /> : null}
              <AnimatedPath animatedProps={areaProps} d={area} fill="url(#trendFill)" />
              <AnimatedPath animatedProps={lineProps} d={line} fill="none" stroke={theme.primary} strokeDasharray={[length, length]} strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} />
              {selected !== null ? <Line stroke={theme.text} strokeOpacity={0.35} strokeWidth={1} x1={x(active)} x2={x(active)} y1={0} y2={HEIGHT} /> : null}
              {previous[active] !== undefined && selected !== null ? <Circle cx={x(active)} cy={y(previous[active])} fill={theme.subText} r={4} /> : null}
              {current[active] !== undefined ? <Circle cx={x(active)} cy={y(current[active])} fill={theme.primary} r={6} stroke={theme.card} strokeWidth={3} /> : null}
            </Svg>
          ) : null}
        </View>
      </GestureDetector>
      <View style={styles.axis}>
        {[0, Math.floor((count - 1) / 2), count - 1].map((index) => <Text key={index} style={[styles.axisText, { color: theme.subText }]}>{dayLabel(index)}</Text>)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  readout: { gap: 8, marginBottom: 14 },
  day: { fontSize: 13, fontWeight: "700" },
  legend: { flexDirection: "row", gap: 16 },
  legendItem: { flex: 1, gap: 3, minWidth: 0 },
  legendLabel: { alignItems: "center", flexDirection: "row", gap: 7 },
  swatch: { borderRadius: 2, height: 4, width: 14 },
  label: { flexShrink: 1, fontSize: 13, fontWeight: "600" },
  value: { fontSize: 19, fontVariant: ["tabular-nums"], fontWeight: "800" },
  axis: { flexDirection: "row", justifyContent: "space-between", marginTop: 8 },
  axisText: { fontSize: 11, fontVariant: ["tabular-nums"], fontWeight: "600" },
});
