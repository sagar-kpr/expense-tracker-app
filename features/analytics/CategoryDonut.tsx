import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeIn, interpolateColor, useAnimatedStyle, useSharedValue, withTiming, ZoomIn } from "react-native-reanimated";

import { useTheme } from "@/context/ThemeContext";
import { formatPercent } from "@/services/financialMetrics";
import { spreadAngles } from "@/services/ringLayout";
import { AnimatedMoney, Donut, type IconName, PressableScale } from "@/ui";

export type CategorySlice = { key: string; label: string; icon: IconName; color: string; value: number };

const TILE = 46;
/** Space between an icon and the ring. */
const TILE_GAP = 12;
/** Least space between two icons. */
const TILE_SPACE = 16;
const MAX_WIDTH = 330;

function CategoryTile({ slice, index, active, percent, x, y, onPress }: { slice: CategorySlice; index: number; active: boolean; percent: string; x: number; y: number; onPress: () => void }) {
  const { theme } = useTheme();
  const focus = useSharedValue(0);

  useEffect(() => {
    focus.value = withTiming(active ? 1 : 0, { duration: 320, easing: Easing.inOut(Easing.cubic) });
  }, [active, focus]);

  const style = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(focus.value, [0, 1], [`${slice.color}22`, slice.color]),
    transform: [{ scale: 1 + focus.value * 0.12 }],
  }));
  const activeIcon = useAnimatedStyle(() => ({ opacity: focus.value }));
  const idleIcon = useAnimatedStyle(() => ({ opacity: 1 - focus.value }));

  return (
    <Animated.View entering={ZoomIn.delay(250 + index * 80).springify().damping(13)} style={[styles.position, { left: x - TILE / 2, top: y - TILE / 2 }]}>
      <PressableScale accessibilityLabel={`${slice.label}, ${percent}`} accessibilityState={{ selected: active }} onPress={onPress} scaleTo={0.9}>
        <Animated.View style={[styles.tile, style]}>
          <Animated.View style={idleIcon}>
            <Ionicons color={slice.color} name={slice.icon} size={21} />
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, styles.center, activeIcon]}>
            <Ionicons color={theme.card} name={slice.icon} size={21} />
          </Animated.View>
        </Animated.View>
      </PressableScale>
    </Animated.View>
  );
}

type Props = {
  slices: CategorySlice[];
  total: number;
  hidden: boolean;
  selectedKey: string | null;
  onSelect: (key: string | null) => void;
};

/** Spending ring with one touchable icon per slice. */
export default function CategoryDonut({ slices, total, hidden, selectedKey, onSelect }: Props) {
  const { theme } = useTheme();
  const [width, setWidth] = useState(0);
  const size = Math.min(width, MAX_WIDTH);
  const ring = size - (TILE + TILE_GAP) * 2;
  const orbit = ring / 2 + TILE_GAP + TILE / 2;
  const angles = spreadAngles(slices.map((slice) => slice.value), 2 * Math.asin(Math.min((TILE + TILE_SPACE) / (2 * orbit), 1)));
  // Leave out the empty strip above or below the ring when no icon sits there.
  const heights = angles.map((angle) => size / 2 - Math.cos(angle) * orbit);
  const top = Math.min(size / 2 - ring / 2, ...heights.map((y) => y - TILE / 2 - 4));
  const bottom = Math.max(size / 2 + ring / 2, ...heights.map((y) => y + TILE / 2 + 4));
  const picked = slices.find((slice) => slice.key === selectedKey);
  const percentOf = (value: number) => formatPercent((value / total) * 100);

  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={[styles.stage, { height: size > 0 ? bottom - top : MAX_WIDTH }]}>
      {size > 0 ? (
        <View style={{ height: size, marginTop: -top, width: size }}>
          <View style={[StyleSheet.absoluteFill, styles.center]}>
            <Donut dimOpacity={0.4} onSelect={onSelect} segments={slices} selectedKey={picked?.key ?? null} size={ring} strokeWidth={Math.round(ring * 0.1)} trackColor={theme.elevated}>
              {ring >= 160 ? (
                <Animated.View key={picked?.key ?? "all"} entering={FadeIn.duration(320)}>
                  <Ionicons color={picked?.color ?? theme.subText} name={picked?.icon ?? "wallet"} size={26} />
                </Animated.View>
              ) : null}
              <Text numberOfLines={1} style={[styles.label, { color: theme.subText }]}>{picked?.label ?? "Spent"}</Text>
              <AnimatedMoney hidden={hidden} style={[styles.total, { color: theme.text, fontSize: Math.min(Math.round(ring * 0.13), 27) }]} value={picked?.value ?? total} />
              <Text style={[styles.label, { color: theme.subText }]}>{picked ? percentOf(picked.value) : `${slices.length} ${slices.length === 1 ? "category" : "categories"}`}</Text>
            </Donut>
          </View>
          {slices.map((slice, index) => (
            <CategoryTile
              key={slice.key}
              active={slice.key === picked?.key}
              index={index}
              onPress={() => onSelect(slice.key === selectedKey ? null : slice.key)}
              percent={percentOf(slice.value)}
              slice={slice}
              x={size / 2 + Math.sin(angles[index]) * orbit}
              y={heights[index]}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { alignItems: "center", alignSelf: "stretch" },
  center: { alignItems: "center", justifyContent: "center" },
  position: { position: "absolute" },
  tile: { alignItems: "center", borderRadius: 16, height: TILE, justifyContent: "center", width: TILE },
  label: { fontSize: 13, fontWeight: "600" },
  total: { fontWeight: "800", letterSpacing: -0.8, textAlign: "center", width: "100%" },
});
