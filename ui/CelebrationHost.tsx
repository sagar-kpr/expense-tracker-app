import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeOut, ZoomIn } from "react-native-reanimated";

import { useTheme } from "@/context/ThemeContext";
import { useCelebration } from "@/store/useCelebration";
import { radius } from "@/theme";
import SuccessMark from "@/ui/SuccessMark";

/** Short confirmation above the app. It never blocks touches. */
export default function CelebrationHost() {
  const { theme } = useTheme();
  const { current, clear } = useCelebration();

  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(clear, current.kind === "goal" ? 2200 : 1100);
    return () => clearTimeout(timer);
  }, [clear, current]);

  if (!current) return null;

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.host]}>
      <Animated.View key={current.id} accessibilityLiveRegion="polite" entering={ZoomIn.springify().damping(18).stiffness(230)} exiting={FadeOut.duration(180)} style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border, shadowColor: theme.shadow }]}>
        <SuccessMark confetti={current.kind === "goal"} size={current.kind === "goal" ? 88 : 60} />
        <Animated.Text entering={FadeIn.delay(180)} style={[styles.text, { color: theme.text }]}>{current.message}</Animated.Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { alignItems: "center", justifyContent: "center", zIndex: 50 },
  card: { alignItems: "center", borderRadius: radius.xl, borderWidth: 1, elevation: 12, gap: 14, maxWidth: 280, minWidth: 170, padding: 26, shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.18, shadowRadius: 28 },
  text: { fontSize: 16, fontWeight: "800", textAlign: "center" },
});
