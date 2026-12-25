import { Ionicons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { ActivityIndicator, type StyleProp, StyleSheet, Text, TextInput, type TextInputProps, View, type ViewStyle } from "react-native";
import Animated, { Extrapolation, FadeIn, FadeInDown, FadeOut, interpolate, LinearTransition, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import useScreenLayout from "@/components/useScreenLayout";
import { useTheme } from "@/context/ThemeContext";
import { motion, radius } from "@/theme";
import PressableScale from "@/ui/PressableScale";
import { ScrollContext } from "@/ui/scroll";

export { default as AnimatedMoney } from "@/ui/AnimatedMoney";
export { default as BarChart } from "@/ui/BarChart";
export { default as Donut } from "@/ui/Donut";
export { default as HeroCard } from "@/ui/HeroCard";
export { default as PairedBars } from "@/ui/PairedBars";
export { default as PressableScale } from "@/ui/PressableScale";
export { default as LineChart } from "@/ui/LineChart";
export { default as ProgressBar } from "@/ui/ProgressBar";
export { default as Segmented } from "@/ui/Segmented";
export { default as StackedBars } from "@/ui/StackedBars";
export { default as Sheet } from "@/ui/Sheet";
export { default as SuccessMark } from "@/ui/SuccessMark";
export { ShrinkOnScroll } from "@/ui/scroll";

export type IconName = keyof typeof Ionicons.glyphMap;

/** Items keep their place in the entrance order and glide when the list changes. */
export function Reveal({ children, index = 0, style }: { children: ReactNode; index?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View
      entering={FadeInDown.delay(Math.min(index, 8) * motion.stagger).springify().damping(20).stiffness(170)}
      exiting={FadeOut.duration(150)}
      layout={LinearTransition.springify().damping(22).stiffness(190)}
      style={style}
    >
      {children}
    </Animated.View>
  );
}

type ScreenProps = {
  title: string;
  eyebrow?: string;
  right?: ReactNode;
  onBack?: () => void;
  /** Slim bar that replaces the main content once it has scrolled away. */
  compactBar?: ReactNode;
  children: ReactNode;
};

export function Screen({ title, eyebrow, right, onBack, compactBar, children }: ScreenProps) {
  const { theme } = useTheme();
  const layout = useScreenLayout();
  const insets = useSafeAreaInsets();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });
  const barStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [190, 240], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(scrollY.value, [190, 240], [-24, 0], Extrapolation.CLAMP) }],
  }));

  return (
    <ScrollContext.Provider value={scrollY}>
      <View style={{ backgroundColor: theme.background, flex: 1 }}>
        <Animated.ScrollView
          contentContainerStyle={[styles.screen, layout.contentStyle]}
          keyboardShouldPersistTaps="handled"
          onScroll={onScroll}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
          style={styles.flex}
        >
          <Animated.View entering={FadeIn.duration(300)} style={styles.header}>
            {onBack ? <IconButton icon="arrow-back" label="Go back" onPress={onBack} /> : null}
            <View style={styles.flex}>
              {eyebrow ? <Text style={[styles.eyebrow, { color: theme.subText }]}>{eyebrow}</Text> : null}
              <Text accessibilityRole="header" adjustsFontSizeToFit numberOfLines={1} style={[styles.title, { color: theme.text }]}>{title}</Text>
            </View>
            {right}
          </Animated.View>
          {children}
        </Animated.ScrollView>
        {compactBar ? (
          <Animated.View accessibilityElementsHidden aria-hidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={[styles.compactBar, { backgroundColor: theme.card, borderBottomColor: theme.border, paddingLeft: insets.left + 20, paddingRight: insets.right + 20, paddingTop: insets.top + 12 }, barStyle]}>
            {compactBar}
          </Animated.View>
        ) : null}
      </View>
    </ScrollContext.Provider>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { theme } = useTheme();

  return <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }, style]}>{children}</View>;
}

export function SectionHeader({ title, action, onPress }: { title: string; action?: string; onPress?: () => void }) {
  const { theme } = useTheme();

  return (
    <View style={styles.sectionHeader}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: theme.text }]}>{title}</Text>
      {action && onPress ? (
        <PressableScale hitSlop={10} onPress={onPress}>
          <Text style={[styles.sectionAction, { color: theme.primary }]}>{action}</Text>
        </PressableScale>
      ) : null}
    </View>
  );
}

export function IconButton({ icon, label, onPress, badge, color }: { icon: IconName; label: string; onPress: () => void; badge?: number; color?: string }) {
  const { theme } = useTheme();

  return (
    <PressableScale accessibilityLabel={label} onPress={onPress} scaleTo={0.9} style={[styles.iconButton, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <Ionicons color={color || theme.text} name={icon} size={21} />
      {badge ? (
        <Animated.View entering={FadeIn} exiting={FadeOut} style={[styles.badge, { backgroundColor: theme.danger, borderColor: theme.background }]}>
          <Text allowFontScaling={false} style={[styles.badgeText, { color: theme.background }]}>{badge > 9 ? "9+" : badge}</Text>
        </Animated.View>
      ) : null}
    </PressableScale>
  );
}

export function IconTile({ icon, color, size = 44 }: { icon: IconName; color: string; size?: number }) {
  return (
    <View style={{ alignItems: "center", backgroundColor: `${color}22`, borderRadius: size * 0.34, height: size, justifyContent: "center", width: size }}>
      <Ionicons color={color} name={icon} size={size * 0.46} />
    </View>
  );
}

export function Chip({ label, selected, onPress, icon }: { label: string; selected?: boolean; onPress: () => void; icon?: IconName }) {
  const { theme } = useTheme();
  const color = selected ? theme.onPrimary : theme.text;

  return (
    <PressableScale
      accessibilityLabel={label}
      accessibilityState={{ selected: Boolean(selected) }}
      onPress={onPress}
      scaleTo={0.94}
      style={[styles.chip, { backgroundColor: selected ? theme.primary : theme.card, borderColor: selected ? theme.primary : theme.border }]}
    >
      {icon ? <Ionicons color={color} name={icon} size={16} /> : null}
      <Text style={[styles.chipText, { color }]}>{label}</Text>
    </PressableScale>
  );
}

export function Button({ label, onPress, tone = "primary", loading, disabled, icon, trailingIcon, style }: { label: string; onPress: () => void; tone?: "primary" | "soft" | "danger"; loading?: boolean; disabled?: boolean; icon?: IconName; trailingIcon?: IconName; style?: StyleProp<ViewStyle> }) {
  const { theme } = useTheme();
  const colors = {
    primary: [theme.primary, theme.onPrimary],
    soft: [theme.elevated, theme.text],
    danger: [theme.dangerSoft, theme.danger],
  }[tone];

  return (
    <PressableScale accessibilityLabel={label} accessibilityState={{ busy: Boolean(loading), disabled: Boolean(disabled || loading) }} disabled={disabled || loading} onPress={onPress} style={[styles.button, { backgroundColor: colors[0] }, style]}>
      {loading ? <ActivityIndicator color={colors[1]} /> : icon ? <Ionicons color={colors[1]} name={icon} size={19} /> : null}
      <Text style={[styles.buttonText, { color: colors[1] }]}>{label}</Text>
      {trailingIcon && !loading ? <Ionicons color={colors[1]} name={trailingIcon} size={19} style={styles.trailingIcon} /> : null}
    </PressableScale>
  );
}

export function EmptyState({ icon, title, text, action, onPress }: { icon: IconName; title: string; text: string; action?: string; onPress?: () => void }) {
  const { theme } = useTheme();

  return (
    <Animated.View entering={FadeIn.duration(350)} style={styles.empty}>
      <IconTile color={theme.primary} icon={icon} size={56} />
      <Text style={[styles.emptyTitle, { color: theme.text }]}>{title}</Text>
      <Text style={[styles.emptyText, { color: theme.subText }]}>{text}</Text>
      {action && onPress ? <Button label={action} onPress={onPress} style={{ marginTop: 8, paddingHorizontal: 24 }} tone="soft" /> : null}
    </Animated.View>
  );
}

export function Field({ label, error, style, ...props }: TextInputProps & { label: string; error?: string }) {
  const { theme } = useTheme();

  return (
    <View style={{ gap: 8 }}>
      <Text style={[styles.fieldLabel, { color: theme.subText }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={theme.subText}
        selectionColor={theme.primary}
        {...props}
        style={[styles.field, { backgroundColor: theme.background, borderColor: error ? theme.danger : theme.border, color: theme.text }, style]}
      />
      {error ? <Text accessibilityLiveRegion="polite" style={{ color: theme.danger, fontSize: 13 }}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  screen: { alignSelf: "center", gap: 22, maxWidth: 720, width: "100%" },
  header: { alignItems: "center", flexDirection: "row", gap: 14 },
  compactBar: { borderBottomWidth: 1, left: 0, paddingBottom: 12, position: "absolute", right: 0, top: 0 },
  eyebrow: { fontSize: 14, fontWeight: "600", marginBottom: 2 },
  title: { fontSize: 30, fontWeight: "800", letterSpacing: -0.8 },
  card: { borderRadius: radius.lg, borderWidth: 1, padding: 18 },
  sectionHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", marginBottom: 12 },
  sectionTitle: { fontSize: 19, fontWeight: "800", letterSpacing: -0.3 },
  sectionAction: { fontSize: 14, fontWeight: "700" },
  iconButton: { alignItems: "center", borderRadius: 16, borderWidth: 1, height: 46, justifyContent: "center", width: 46 },
  badge: { alignItems: "center", borderRadius: 11, borderWidth: 2, height: 22, justifyContent: "center", minWidth: 22, paddingHorizontal: 4, position: "absolute", right: -6, top: -6 },
  badgeText: { fontSize: 10, fontWeight: "800" },
  chip: { alignItems: "center", borderRadius: radius.pill, borderWidth: 1, flexDirection: "row", gap: 7, minHeight: 42, paddingHorizontal: 15 },
  chipText: { fontSize: 14, fontWeight: "700" },
  button: { alignItems: "center", borderRadius: radius.md, flexDirection: "row", gap: 10, justifyContent: "center", minHeight: 54, paddingHorizontal: 18 },
  trailingIcon: { position: "absolute", right: 20 },
  buttonText: { fontSize: 16, fontWeight: "800" },
  empty: { alignItems: "center", gap: 8, paddingHorizontal: 20, paddingVertical: 28 },
  emptyTitle: { fontSize: 17, fontWeight: "800", marginTop: 6 },
  emptyText: { fontSize: 14, lineHeight: 21, maxWidth: 320, textAlign: "center" },
  fieldLabel: { fontSize: 14, fontWeight: "700" },
  field: { borderRadius: radius.md, borderWidth: 1, fontSize: 16, minHeight: 54, paddingHorizontal: 16 },
});
