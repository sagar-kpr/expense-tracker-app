import { Ionicons } from "@expo/vector-icons";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "@/context/ThemeContext";
import { motion } from "@/theme";
import { type IconName, PressableScale } from "@/ui";

const TABS: Record<string, { label: string; icon: IconName; active: IconName }> = {
  index: { label: "Home", icon: "home-outline", active: "home" },
  history: { label: "History", icon: "receipt-outline", active: "receipt" },
  analytics: { label: "Analytics", icon: "pie-chart-outline", active: "pie-chart" },
  profile: { label: "Profile", icon: "person-outline", active: "person" },
};
const PADDING = 8;

function TabItem({ name, focused, onPress }: { name: string; focused: boolean; onPress: () => void }) {
  const { theme } = useTheme();
  const tab = TABS[name];
  const active = useSharedValue(focused ? 1 : 0);

  useEffect(() => {
    active.value = withSpring(focused ? 1 : 0, motion.settle);
  }, [active, focused]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(active.value, [0, 1], [0, -1]) }, { scale: interpolate(active.value, [0, 1], [1, 1.1]) }],
  }));
  const color = focused ? theme.primary : theme.subText;

  return (
    <PressableScale accessibilityLabel={tab.label} accessibilityRole="tab" accessibilityState={{ selected: focused }} onPress={onPress} scaleTo={0.92} style={styles.item}>
      <Animated.View style={iconStyle}><Ionicons color={color} name={focused ? tab.active : tab.icon} size={23} /></Animated.View>
      <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={[styles.label, { color }]}>{tab.label}</Text>
    </PressableScale>
  );
}

export default function BottomNavbar({ state, navigation, openModal }: BottomTabBarProps & { openModal: () => void }) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  const itemWidth = width > 0 ? (width - PADDING * 2) / state.routes.length : 0;
  const x = useSharedValue(0);

  useEffect(() => {
    x.value = withSpring(state.index * itemWidth, motion.settle);
  }, [itemWidth, state.index, x]);

  const pillStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View style={{ backgroundColor: theme.background, paddingBottom: Math.max(insets.bottom, 10), paddingLeft: insets.left + 14, paddingRight: insets.right + 14, paddingTop: 10 }}>
      <View accessibilityRole="tablist" onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={[styles.bar, { backgroundColor: theme.card, borderColor: theme.border, shadowColor: theme.shadow }]}>
        <Animated.View style={[styles.pill, { backgroundColor: theme.primarySoft, width: itemWidth }, pillStyle]} />
        {state.routes.map((route, index) => {
          if (route.name === "add") {
            return (
              <View key={route.key} style={styles.item}>
                <PressableScale accessibilityLabel="Add transaction" onPress={openModal} scaleTo={0.88} style={[styles.add, { backgroundColor: theme.primary, shadowColor: theme.primary }]}>
                  <Ionicons color={theme.onPrimary} name="add" size={30} />
                </PressableScale>
              </View>
            );
          }

          const focused = state.index === index;
          return (
            <TabItem
              key={route.key}
              focused={focused}
              name={route.name}
              onPress={() => {
                const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
              }}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { alignSelf: "center", borderRadius: 26, borderWidth: 1, elevation: 8, flexDirection: "row", maxWidth: 620, padding: PADDING, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.08, shadowRadius: 20, width: "100%" },
  pill: { borderRadius: 19, bottom: PADDING, left: PADDING, position: "absolute", top: PADDING },
  item: { alignItems: "center", flex: 1, gap: 4, justifyContent: "center", minHeight: 54, minWidth: 0 },
  label: { fontSize: 11, fontWeight: "700" },
  add: { alignItems: "center", borderRadius: 18, elevation: 4, height: 52, justifyContent: "center", shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.28, shadowRadius: 10, width: 52 },
});
