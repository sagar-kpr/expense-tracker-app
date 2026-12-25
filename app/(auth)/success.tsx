import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "@/context/ThemeContext";
import { useOnboardingStore } from "@/store/useOnboardingStore";
import { Button, SuccessMark } from "@/ui";

export default function SuccessScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const setShowSuccess = useOnboardingStore((state) => state.setShowSuccess);

  useEffect(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }, []);

  return (
    <View style={[styles.screen, { backgroundColor: theme.background, paddingBottom: insets.bottom + 28, paddingTop: insets.top + 28 }]}>
      <View style={styles.center}>
        <SuccessMark confetti size={128} />
        <Animated.Text accessibilityRole="header" entering={FadeInDown.delay(250).springify().damping(20)} style={[styles.title, { color: theme.text }]}>You’re all set</Animated.Text>
        <Animated.Text entering={FadeInDown.delay(330).springify().damping(20)} style={[styles.text, { color: theme.subText }]}>Add your first expense to start tracking.</Animated.Text>
      </View>
      <Animated.View entering={FadeInDown.delay(450).springify().damping(20)} style={styles.action}>
        <Button label="Go to my dashboard" onPress={() => { setShowSuccess(false); router.replace("/(tabs)"); }} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { alignItems: "center", flex: 1, overflow: "hidden", paddingHorizontal: 24 },
  center: { alignItems: "center", flex: 1, justifyContent: "center" },
  title: { fontSize: 34, fontWeight: "800", letterSpacing: -1, marginTop: 40, textAlign: "center" },
  text: { fontSize: 16, lineHeight: 24, marginTop: 10, textAlign: "center" },
  action: { maxWidth: 520, width: "100%" },
});
