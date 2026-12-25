import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeOut, interpolateColor, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, ZoomIn } from "react-native-reanimated";

import { type IconName, Donut } from "@/ui";

export const RING_CATEGORIES: { key: string; icon: IconName; color: string; share: number }[] = [
  { key: "Food", icon: "fast-food", color: "#3EE0B0", share: 26 },
  { key: "Shopping", icon: "bag", color: "#F2C14E", share: 18 },
  { key: "Travel", icon: "airplane", color: "#6FB1FF", share: 16 },
  { key: "Bills", icon: "bulb", color: "#FF8F86", share: 24 },
  { key: "Health", icon: "medical", color: "#F59BC8", share: 16 },
];
const SEGMENTS = RING_CATEGORIES.map(({ key, share, color }) => ({ key, value: share, color }));
const TILE = 50;
const STEP_MS = 1700;
/** Drawn at one size, then scaled, so it keeps its proportions on small phones. */
const SIZE = 340;

function CategoryTile({ item, index, active, x, y }: { item: (typeof RING_CATEGORIES)[number]; index: number; active: boolean; x: number; y: number }) {
  const focus = useSharedValue(0);

  useEffect(() => {
    focus.value = withSpring(active ? 1 : 0, { damping: 13, stiffness: 170 });
  }, [active, focus]);

  const style = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(focus.value, [0, 1], ["#1B4238", item.color]),
    transform: [{ scale: 1 + focus.value * 0.2 }],
  }));

  return (
    <Animated.View entering={ZoomIn.delay(350 + index * 90).springify().damping(13)} style={[styles.position, { left: x - TILE / 2, top: y - TILE / 2 }]}>
      <Animated.View style={[styles.tile, style]}>
        <Ionicons color={active ? "#0A2E26" : item.color} name={item.icon} size={22} />
      </Animated.View>
    </Animated.View>
  );
}

/** The category lit up now. It moves on by itself, unless motion is reduced. */
export function useRingCategory() {
  const reducedMotion = useReducedMotion();
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (reducedMotion) return;
    const timer = setInterval(() => setStep((value) => value + 1), STEP_MS);

    return () => clearInterval(timer);
  }, [reducedMotion]);

  return RING_CATEGORIES[step % RING_CATEGORIES.length];
}

/** Welcome picture: spending sorts itself into categories. It shows no amounts. */
export default function CategoryRing({ size: shownSize, active }: { size: number; active: (typeof RING_CATEGORIES)[number] }) {
  const size = SIZE;
  const ring = size - TILE * 2 - 36;

  return (
    <View aria-hidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={[styles.center, { height: shownSize, width: shownSize }]}>
      <View style={{ height: size, transform: [{ scale: shownSize / size }], width: size }}>
      <View style={[StyleSheet.absoluteFill, styles.center]}>
        <Donut dimOpacity={0.5} segments={SEGMENTS} selectedKey={active.key} size={ring} strokeWidth={Math.round(ring * 0.11)} trackColor="rgba(255,255,255,0.07)">
          <Animated.View key={active.key} entering={ZoomIn.springify().damping(13).stiffness(190)} exiting={FadeOut.duration(120)} style={styles.label}>
            <Ionicons color={active.color} name={active.icon} size={58} />
          </Animated.View>
        </Donut>
      </View>
      {RING_CATEGORIES.map((item, index) => {
        const before = RING_CATEGORIES.slice(0, index).reduce((sum, category) => sum + category.share, 0);
        const angle = ((before + item.share / 2) / 100) * Math.PI * 2 - Math.PI / 2;
        const distance = ring / 2 + TILE / 2 + 11;

        return <CategoryTile key={item.key} active={item.key === active.key} index={index} item={item} x={size / 2 + Math.cos(angle) * distance} y={size / 2 + Math.sin(angle) * distance} />;
      })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  position: { position: "absolute" },
  tile: { alignItems: "center", borderRadius: 17, height: TILE, justifyContent: "center", width: TILE },
  label: { alignItems: "center" },
});
