import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import CategoryRing from "@/features/auth/CategoryRing";
import { INTRO_BACKGROUND } from "@/features/intro/Intro";
import { useIntro } from "@/store/useIntro";
import { Button, PressableScale } from "@/ui";
import Logo from "@/ui/Logo";

const rise = (delay: number) => FadeInDown.delay(delay).springify().damping(19).stiffness(160);

export default function WelcomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [stage, setStage] = useState({ width: 0, height: 0 });
  const introDone = useIntro((state) => state.done);

  if (!introDone) return <View style={styles.screen} />;

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom + 20, paddingTop: insets.top + 20 }]}>
      <View style={styles.frame}>
        <Animated.View entering={FadeIn.duration(350)} style={styles.brand}>
          <Logo accent="#3EE0B0" background={INTRO_BACKGROUND} color="#FFFFFF" size={34} />
          <Text style={styles.brandText}>Expense Tracker</Text>
        </Animated.View>
        <View onLayout={(event) => setStage(event.nativeEvent.layout)} style={styles.stage}>
          {stage.height > 0 ? <CategoryRing size={Math.min(stage.width, stage.height - 12, 352)} /> : null}
        </View>
        <Animated.Text accessibilityRole="header" entering={rise(160)} style={styles.title}>Every rupee,{"\n"}accounted for.</Animated.Text>
        <Animated.Text entering={rise(230)} style={styles.text}>See where your money goes, without the paperwork.</Animated.Text>
        <Animated.View entering={rise(310)}>
          <PressableScale accessibilityLabel="Create account" onPress={() => router.push("/(auth)/signup")} style={styles.primary}><Text style={styles.primaryText}>Create account</Text></PressableScale>
        </Animated.View>
        <Animated.View entering={rise(380)}>
          <Button label="Log in" onPress={() => router.push("/(auth)/login")} style={styles.secondary} />
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: INTRO_BACKGROUND, flex: 1, paddingHorizontal: 24 },
  frame: { alignSelf: "center", flex: 1, maxWidth: 520, width: "100%" },
  brand: { alignItems: "center", flexDirection: "row", gap: 10 },
  brandText: { color: "#FFFFFF", fontSize: 17, fontWeight: "800", letterSpacing: -0.3 },
  stage: { alignItems: "center", flex: 1, justifyContent: "center", minHeight: 0 },
  title: { color: "#FFFFFF", fontSize: 36, fontWeight: "800", letterSpacing: -1.3, lineHeight: 41 },
  text: { color: "rgba(255,255,255,0.76)", fontSize: 16, lineHeight: 24, marginBottom: 24, marginTop: 10 },
  primary: { alignItems: "center", backgroundColor: "#C9F26B", borderRadius: 18, justifyContent: "center", minHeight: 56 },
  primaryText: { color: "#0A2E26", fontSize: 16, fontWeight: "800" },
  secondary: { backgroundColor: "rgba(255,255,255,0.1)", marginTop: 10 },
});
