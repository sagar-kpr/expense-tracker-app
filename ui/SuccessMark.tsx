import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, type SharedValue, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";

import { useTheme } from "@/context/ThemeContext";

const AnimatedPath = Animated.createAnimatedComponent(Path);
const TICK_LENGTH = 36;
const PIECES = 16;

function Piece({ index, burst, size, color }: { index: number; burst: SharedValue<number>; size: number; color: string }) {
  const angle = (index / PIECES) * Math.PI * 2;
  const distance = size * (index % 2 ? 1.15 : 0.9);
  const style = useAnimatedStyle(() => ({
    opacity: burst.value === 0 ? 0 : 1 - burst.value,
    transform: [
      { translateX: Math.cos(angle) * distance * burst.value },
      { translateY: Math.sin(angle) * distance * burst.value + 26 * burst.value * burst.value },
      { rotate: `${burst.value * 220}deg` },
    ],
  }));

  return <Animated.View style={[styles.piece, { backgroundColor: color, borderRadius: index % 3 ? 2 : 5 }, style]} />;
}

/** A tick that draws itself. Confetti is kept for real milestones. */
export default function SuccessMark({ size = 96, confetti = false }: { size?: number; confetti?: boolean }) {
  const { theme } = useTheme();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(0.6);
  const tick = useSharedValue(0);
  const burst = useSharedValue(0);

  useEffect(() => {
    scale.value = withSpring(1, { damping: 12, stiffness: 190 });
    tick.value = withDelay(120, withTiming(1, { duration: 320, easing: Easing.out(Easing.cubic) }));
    if (confetti && !reducedMotion) {
      burst.value = withDelay(180, withTiming(1, { duration: 1100, easing: Easing.out(Easing.quad) }));
    }
  }, [burst, confetti, reducedMotion, scale, tick]);

  const circleStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const tickProps = useAnimatedProps(() => ({ strokeDashoffset: TICK_LENGTH * (1 - tick.value) }));
  const colors = [theme.accent, theme.primary, "#F2A93B", "#2878E3"];

  return (
    <View style={[styles.center, { height: size, width: size }]}>
      {confetti ? Array.from({ length: PIECES }, (_, index) => <Piece key={index} burst={burst} color={colors[index % colors.length]} index={index} size={size} />) : null}
      <Animated.View style={[styles.center, { backgroundColor: theme.primary, borderRadius: size / 2, height: size, width: size }, circleStyle]}>
        <Svg height={size * 0.56} viewBox="0 0 32 32" width={size * 0.56}>
          <AnimatedPath animatedProps={tickProps} d="M5 17 L13 25 L27 8" fill="none" stroke={theme.onPrimary} strokeDasharray={[TICK_LENGTH, TICK_LENGTH]} strokeLinecap="round" strokeLinejoin="round" strokeWidth={4} />
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  piece: { height: 10, position: "absolute", width: 10 },
});
