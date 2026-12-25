import { Ionicons } from "@expo/vector-icons";
import { type ReactNode, useId } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown, FadeInUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { useTheme } from "@/context/ThemeContext";
import { radius } from "@/theme";
import { PressableScale } from "@/ui";

type Props = { title: string; subtitle: string; onBack?: () => void; children: ReactNode };

/** Shared frame for signing in and first-time setup. */
export default function AuthScreen({ title, subtitle, onBack, children }: Props) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const id = `auth${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ backgroundColor: theme.background, flex: 1 }}>
      <ScrollView bounces={false} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={[styles.hero, { backgroundColor: theme.hero[0], paddingTop: insets.top + 16 }]}>
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg height="100%" width="100%">
              <Defs>
                <LinearGradient id={id} x1="0" x2="1" y1="0" y2="1">
                  <Stop offset="0" stopColor={theme.hero[0]} />
                  <Stop offset="1" stopColor={theme.hero[1]} />
                </LinearGradient>
              </Defs>
              <Rect fill={`url(#${id})`} height="100%" width="100%" />
              {[90, 145, 205].map((r, index) => <Circle key={r} cx="100%" cy="0%" fill="none" r={r} stroke={theme.accent} strokeOpacity={0.16 - index * 0.045} strokeWidth={1.5} />)}
            </Svg>
          </View>
          <View style={styles.inner}>
            {onBack ? <View style={styles.back}><PressableScale accessibilityLabel="Back" hitSlop={8} onPress={onBack} scaleTo={0.9} style={styles.backButton}><Ionicons color="#FFFFFF" name="chevron-back" size={22} /></PressableScale></View> : null}
            <Animated.Text accessibilityRole="header" entering={FadeInUp.springify().damping(20).stiffness(150)} style={styles.title}>{title}</Animated.Text>
            <Animated.Text entering={FadeInUp.delay(80).springify().damping(20).stiffness(150)} style={styles.subtitle}>{subtitle}</Animated.Text>
          </View>
        </View>
        <Animated.View entering={FadeInDown.delay(120).springify().damping(22).stiffness(150)} style={[styles.body, { backgroundColor: theme.background, paddingBottom: insets.bottom + 28 }]}>
          <View style={[styles.inner, styles.form]}>{children}</View>
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function FormMessage({ text, tone = "danger" }: { text: string; tone?: "danger" | "primary" }) {
  const { theme } = useTheme();

  return text ? <Animated.View entering={FadeInDown.duration(200)}><Text accessibilityLiveRegion="polite" style={{ color: theme[tone], fontSize: 15, fontWeight: "600", lineHeight: 22 }}>{text}</Text></Animated.View> : null;
}

const styles = StyleSheet.create({
  content: { flexGrow: 1 },
  hero: { overflow: "hidden", paddingBottom: 64, paddingHorizontal: 24 },
  inner: { alignSelf: "center", maxWidth: 520, width: "100%" },
  back: { alignItems: "flex-start", marginBottom: 24 },
  backButton: { alignItems: "center", backgroundColor: "rgba(255,255,255,0.12)", borderRadius: 16, height: 46, justifyContent: "center", width: 46 },
  title: { color: "#FFFFFF", fontSize: 38, fontWeight: "800", letterSpacing: -1.2, lineHeight: 44 },
  subtitle: { color: "rgba(255,255,255,0.78)", fontSize: 16, lineHeight: 24, marginTop: 12, maxWidth: 400 },
  body: { borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, flex: 1, marginTop: -radius.xl, paddingHorizontal: 24, paddingTop: 30 },
  form: { gap: 20 },
});
