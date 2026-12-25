import { useEffect } from "react";
import { View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";

import { motion, radius } from "@/theme";

type Props = {
  /** 0 to 1. Larger values fill the bar. */
  progress: number;
  color: string;
  trackColor: string;
  height?: number;
  delay?: number;
  label?: string;
};

export default function ProgressBar({ progress, color, trackColor, height = 8, delay = 0, label }: Props) {
  const target = Math.min(Math.max(Number.isFinite(progress) ? progress : 0, 0), 1);
  const fill = useSharedValue(0);

  useEffect(() => {
    fill.value = withDelay(
      delay,
      withTiming(target, { duration: motion.progressMs, easing: Easing.out(Easing.cubic) }),
    );
  }, [delay, fill, target]);

  // Sliding a full-width bar is cheaper than animating its width.
  const width = useSharedValue(0);
  const fillStyle = useAnimatedStyle(() => ({
    opacity: width.value > 0 ? 1 : 0,
    transform: [{ translateX: (fill.value - 1) * width.value }],
  }));

  return (
    <View
      onLayout={(event) => {
        width.value = event.nativeEvent.layout.width;
      }}
      accessibilityLabel={label}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(target * 100) }}
      style={{ backgroundColor: trackColor, borderRadius: radius.pill, height, overflow: "hidden" }}
    >
      <Animated.View style={[{ backgroundColor: color, borderRadius: radius.pill, height, width: "100%" }, fillStyle]} />
    </View>
  );
}
