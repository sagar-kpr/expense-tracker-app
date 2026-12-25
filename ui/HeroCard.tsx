import { type ReactNode, useId } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { useTheme } from "@/context/ThemeContext";
import { radius } from "@/theme";

export default function HeroCard({ children }: { children: ReactNode }) {
  const { theme } = useTheme();
  const id = `hero${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  return (
    <View style={[styles.card, { backgroundColor: theme.hero[0], shadowColor: theme.shadow }]}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clip]}>
        <Svg height="100%" width="100%">
          <Defs>
            <LinearGradient id={id} x1="0" x2="1" y1="0" y2="1">
              <Stop offset="0" stopColor={theme.hero[0]} />
              <Stop offset="1" stopColor={theme.hero[1]} />
            </LinearGradient>
          </Defs>
          <Rect fill={`url(#${id})`} height="100%" width="100%" />
          <Circle cx="96%" cy="4%" fill="none" r="70" stroke={theme.accent} strokeOpacity={0.16} strokeWidth={1.5} />
          <Circle cx="96%" cy="4%" fill="none" r="112" stroke={theme.accent} strokeOpacity={0.1} strokeWidth={1.5} />
          <Circle cx="96%" cy="4%" fill="none" r="156" stroke={theme.accent} strokeOpacity={0.06} strokeWidth={1.5} />
        </Svg>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.xl,
    elevation: 8,
    padding: 22,
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.22,
    shadowRadius: 24,
  },
  clip: { borderRadius: radius.xl, overflow: "hidden" },
});
