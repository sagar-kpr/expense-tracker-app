import { Ionicons } from "@expo/vector-icons";
import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, FadeOutUp, LinearTransition, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from "react-native-reanimated";
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";

import { useTheme } from "@/context/ThemeContext";
import type { IconName } from "@/ui";
import Logo from "@/ui/Logo";
import { formatMoney } from "@/utils/money";

export type MoneyCardProps = {
  name?: string;
  detail?: string;
  amount?: number;
  badge?: string;
  icon?: IconName;
  /** Changing this gives the card a small nudge. */
  step?: number;
  small?: boolean;
};

/** Bar heights behind the card. */
const BACKDROP = [46, 78, 60, 104, 88, 128, 98, 146, 120, 166];

const Placeholder = ({ width }: { width: number }) => <View style={[styles.placeholder, { width }]} />;

/** A card that fills itself in while the user answers. */
export default function MoneyCard({ name, detail, amount, badge, icon = "person", step = 0, small }: MoneyCardProps) {
  const { theme } = useTheme();
  const float = useSharedValue(0);
  const nudge = useSharedValue(0);

  useEffect(() => {
    float.value = withRepeat(withTiming(1, { duration: 2400, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [float]);
  useEffect(() => {
    nudge.value = withSequence(withTiming(1, { duration: 130 }), withSpring(0, { damping: 9, stiffness: 160 }));
  }, [nudge, step]);

  const cardStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -4 + float.value * 8 }, { rotate: `${-5 + float.value * 1.6 + nudge.value * 5}deg` }, { scale: (small ? 0.74 : 1) + nudge.value * 0.03 }],
  }));

  return (
    <View aria-hidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={[styles.scene, { height: small ? 136 : 196 }]}>
      <View style={StyleSheet.absoluteFill}>
        <Svg height="100%" preserveAspectRatio="xMidYMid meet" viewBox="0 0 340 196" width="100%">
          {BACKDROP.map((bar, index) => <Rect key={index} fill={theme.primary} fillOpacity={index % 3 === 1 ? 0.2 : 0.1} height={bar} rx={7} width={26} x={6 + index * 33.6} y={184 - bar} />)}
        </Svg>
      </View>
      <Animated.View style={[styles.card, { shadowColor: theme.hero[1] }, cardStyle]}>
        <View style={[StyleSheet.absoluteFill, styles.clip]}>
          <Svg height="100%" width="100%">
            <Defs>
              <LinearGradient id="moneyCard" x1="0" x2="1" y1="0" y2="1"><Stop offset="0" stopColor={theme.hero[0]} /><Stop offset="1" stopColor={theme.hero[1]} /></LinearGradient>
            </Defs>
            <Rect fill="url(#moneyCard)" height="100%" width="100%" />
            <Circle cx="100%" cy="0%" fill="none" r="60" stroke={theme.accent} strokeOpacity={0.2} strokeWidth={1.5} />
            <Circle cx="100%" cy="0%" fill="none" r="96" stroke={theme.accent} strokeOpacity={0.12} strokeWidth={1.5} />
          </Svg>
        </View>
        <View style={styles.top}>
          <Logo accent="#3EE0B0" background={theme.hero[0]} color="#FFFFFF" size={24} />
          {badge ? (
            <Animated.View key={badge} entering={FadeInDown.springify().damping(14)} style={[styles.badge, { backgroundColor: theme.accent }]}>
              <Ionicons color={theme.hero[0]} name="calendar" size={11} />
              <Text allowFontScaling={false} style={[styles.badgeText, { color: theme.hero[0] }]}>{badge}</Text>
            </Animated.View>
          ) : null}
        </View>
        <View style={styles.person}>
          <Animated.View layout={LinearTransition} style={[styles.avatar, { backgroundColor: theme.accent }]}>
            {name ? <Animated.Text key={name[0]} allowFontScaling={false} entering={FadeIn.duration(160)} style={[styles.initial, { color: theme.hero[0] }]}>{name[0].toUpperCase()}</Animated.Text> : <Ionicons color={theme.hero[0]} name={icon} size={17} />}
          </Animated.View>
          <View style={styles.lines}>
            {name ? <Text allowFontScaling={false} numberOfLines={1} style={styles.name}>{name}</Text> : <Placeholder width={92} />}
            {detail ? <Text allowFontScaling={false} numberOfLines={1} style={styles.detail}>{detail}</Text> : <Placeholder width={62} />}
          </View>
        </View>
        {amount ? <Animated.Text allowFontScaling={false} entering={FadeInDown.springify().damping(15)} exiting={FadeOutUp.duration(120)} numberOfLines={1} style={styles.amount}>{formatMoney(amount)}</Animated.Text> : <Placeholder width={118} />}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  scene: { alignItems: "center", alignSelf: "center", justifyContent: "center", maxWidth: 380, width: "100%" },
  card: { borderRadius: 20, elevation: 10, height: 144, justifyContent: "space-between", padding: 16, shadowOffset: { width: 0, height: 14 }, shadowOpacity: 0.3, shadowRadius: 22, width: 226 },
  clip: { borderRadius: 20, overflow: "hidden" },
  top: { alignItems: "center", flexDirection: "row", height: 24, justifyContent: "space-between" },
  badge: { alignItems: "center", borderRadius: 9, flexDirection: "row", gap: 4, paddingHorizontal: 8, paddingVertical: 4 },
  badgeText: { fontSize: 11, fontWeight: "800" },
  person: { alignItems: "center", flexDirection: "row", gap: 10 },
  avatar: { alignItems: "center", borderRadius: 17, height: 34, justifyContent: "center", width: 34 },
  initial: { fontSize: 16, fontWeight: "800" },
  lines: { flex: 1, gap: 6, minWidth: 0 },
  name: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  detail: { color: "rgba(255,255,255,0.72)", fontSize: 11, fontWeight: "600" },
  placeholder: { backgroundColor: "rgba(255,255,255,0.24)", borderRadius: 4, height: 8 },
  amount: { color: "#FFFFFF", fontSize: 21, fontVariant: ["tabular-nums"], fontWeight: "800", letterSpacing: -0.5 },
});
