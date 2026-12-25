import { useFocusEffect } from "@react-navigation/native";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { BackHandler, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, { FadeIn, FadeInLeft, FadeInRight, FadeOutLeft, FadeOutRight, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "@/context/ThemeContext";
import { FormMessage } from "@/features/auth/AuthScreen";
import MoneyCard, { type MoneyCardProps } from "@/features/auth/MoneyCard";
import { useIntro } from "@/store/useIntro";
import { Button, IconButton, ProgressBar } from "@/ui";

type Props = {
  heading: string;
  step: number;
  total: number;
  title: string;
  subtitle: string;
  action: string;
  busy?: boolean;
  error?: string;
  card: MoneyCardProps;
  children: ReactNode;
  footer?: ReactNode;
  onNext: () => void;
  /** Omit on the first step when leaving is not possible. */
  onBack?: () => void;
};

/** One question at a time: steps slide, while the progress, card and button stay put. */
export default function StepFlow({ heading, step, total, title, subtitle, action, busy, error, card, children, footer, onNext, onBack }: Props) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const introDone = useIntro((state) => state.done);
  const [keyboard, setKeyboard] = useState(0);
  // Remember the last step to know which way to slide.
  const [position, setPosition] = useState({ step, forward: true });

  if (position.step !== step) {
    setPosition({ step, forward: step > position.step });
  }

  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", (event) => setKeyboard(event.endCoordinates.height));
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setKeyboard(0));

    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== "android") return undefined;
      const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
        onBack?.();
        return true;
      });

      return () => subscription.remove();
    }, [onBack]),
  );

  if (!introDone) return <View style={{ backgroundColor: theme.background, flex: 1 }} />;

  const space = height - keyboard - insets.top - insets.bottom;
  const forward = position.forward;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ backgroundColor: theme.background, flex: 1 }}>
      <View style={[styles.frame, { paddingBottom: (keyboard ? 0 : insets.bottom) + 18, paddingTop: insets.top + 12 }]}>
        <Animated.View entering={FadeIn.duration(300)} style={styles.header}>
          {onBack ? <IconButton icon="chevron-back" label="Back" onPress={onBack} /> : null}
          <Text style={[styles.heading, { color: theme.text }]}>{heading}</Text>
          <Text style={[styles.count, { color: theme.subText }]}>Step {step + 1} of {total}</Text>
        </Animated.View>
        <View accessible accessibilityLabel={`Step ${step + 1} of ${total}`} style={styles.progress}>
          {Array.from({ length: total }, (_, index) => <View key={index} style={styles.flex}><ProgressBar color={theme.primary} height={4} progress={index <= step ? 1 : 0} trackColor={theme.border} /></View>)}
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={styles.scroll}>
          {space > 430 ? <Animated.View entering={FadeInRight.delay(80).springify().damping(17).stiffness(120)} layout={LinearTransition.duration(220)}><MoneyCard {...card} small={keyboard > 0 || height < 700} step={step} /></Animated.View> : null}
          <Animated.View
            key={step}
            entering={(forward ? FadeInRight : FadeInLeft).springify().damping(22).stiffness(190)}
            exiting={(forward ? FadeOutLeft : FadeOutRight).duration(140)}
            style={styles.step}
          >
            <View>
              <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>{title}</Text>
              <Text style={[styles.subtitle, { color: theme.subText }]}>{subtitle}</Text>
            </View>
            {children}
            <FormMessage text={error || ""} />
          </Animated.View>
        </ScrollView>

        <Button label={action} loading={busy} onPress={onNext} trailingIcon="arrow-forward" />
        {footer && !keyboard ? footer : null}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  frame: { alignSelf: "center", flex: 1, gap: 14, maxWidth: 520, paddingHorizontal: 22, width: "100%" },
  header: { alignItems: "center", flexDirection: "row", gap: 12, minHeight: 46 },
  heading: { flex: 1, fontSize: 16, fontWeight: "800" },
  count: { fontSize: 13, fontVariant: ["tabular-nums"], fontWeight: "700" },
  progress: { flexDirection: "row", gap: 6 },
  scroll: { flex: 1, marginHorizontal: -22 },
  content: { gap: 12, paddingBottom: 12, paddingHorizontal: 22, paddingTop: 8 },
  step: { gap: 20 },
  title: { fontSize: 29, fontWeight: "800", letterSpacing: -0.9 },
  subtitle: { fontSize: 15, lineHeight: 22, marginTop: 6 },
});
