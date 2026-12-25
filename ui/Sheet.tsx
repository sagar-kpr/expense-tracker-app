import { type ReactNode, useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { useTheme } from "@/context/ThemeContext";
import { motion, radius } from "@/theme";
import { IconButton } from "@/ui";

type Props = { visible: boolean; title: string; onClose: () => void; children: ReactNode };

/** Bottom dialog for forms, details, and confirmations. Drag the header down to close. */
export default function Sheet({ visible, title, onClose, children }: Props) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  const open = useSharedValue(0);
  const drag = useSharedValue(0);
  // Keeps the last content on screen while the sheet slides away.
  const content = useRef({ title, children });

  useEffect(() => {
    if (visible) content.current = { title, children };
  });

  useEffect(() => {
    if (visible) {
      setMounted(true);
      drag.value = 0;
      open.value = withSpring(1, motion.sheet);
      return;
    }

    open.value = withTiming(0, { duration: 210, easing: Easing.in(Easing.quad) }, (finished) => {
      if (finished) scheduleOnRN(setMounted, false);
    });
  }, [drag, open, visible]);

  const pan = Gesture.Pan()
    .activeOffsetY(8)
    .onUpdate((event) => {
      drag.value = event.translationY > 0 ? event.translationY : event.translationY * 0.12;
    })
    .onEnd((event) => {
      if (event.translationY > 110 || event.velocityY > 900) {
        scheduleOnRN(onClose);
        // Return if closing was refused, for example while saving.
        drag.value = withDelay(260, withSpring(0, motion.sheet));
      } else {
        drag.value = withSpring(0, motion.sheet);
      }
    });
  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - open.value) * height + drag.value }] }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: Math.min(open.value, 1) * (1 - Math.min(Math.max(drag.value, 0) / height, 0.7)) }));
  const shown = visible ? { title, children } : content.current;

  return (
    <Modal animationType="none" onRequestClose={onClose} statusBarTranslucent transparent visible={visible || mounted}>
      <GestureHandlerRootView style={styles.flex}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.root}>
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(5,15,12,0.55)" }, backdropStyle]}>
            <Pressable accessibilityLabel="Close" onPress={onClose} style={styles.flex} />
          </Animated.View>
          <Animated.View style={[styles.sheet, { backgroundColor: theme.card, paddingBottom: Math.max(insets.bottom, 16) + 8 }, sheetStyle]}>
            <GestureDetector gesture={pan}>
              <View style={styles.dragArea}>
                <View style={[styles.handle, { backgroundColor: theme.border }]} />
                <View style={styles.header}>
                  <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>{shown.title}</Text>
                  <IconButton icon="close" label="Close" onPress={onClose} />
                </View>
              </View>
            </GestureDetector>
            <ScrollView contentContainerStyle={{ gap: 18 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {shown.children}
            </ScrollView>
          </Animated.View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: { flex: 1, justifyContent: "flex-end" },
  sheet: { alignSelf: "center", borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, maxHeight: "90%", maxWidth: 720, paddingHorizontal: 22, width: "100%" },
  dragArea: { paddingBottom: 18, paddingTop: 10 },
  handle: { alignSelf: "center", borderRadius: 3, height: 5, marginBottom: 12, width: 44 },
  header: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  title: { flex: 1, fontSize: 22, fontWeight: "800", letterSpacing: -0.4 },
});
