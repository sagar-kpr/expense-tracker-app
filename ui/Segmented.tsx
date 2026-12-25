import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";

import { useTheme } from "@/context/ThemeContext";
import { motion, radius } from "@/theme";
import PressableScale from "@/ui/PressableScale";

type Props<T extends string> = {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
};

/** Tabs with a thumb that slides to the selected option. */
export default function Segmented<T extends string>({ options, value, onChange }: Props<T>) {
  const { theme } = useTheme();
  const [width, setWidth] = useState(0);
  const index = Math.max(options.findIndex((option) => option.value === value), 0);
  const itemWidth = width > 0 ? (width - 8) / options.length : 0;
  const x = useSharedValue(0);

  useEffect(() => {
    x.value = withSpring(index * itemWidth, motion.settle);
  }, [index, itemWidth, x]);

  const thumbStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View
      accessibilityRole="tablist"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={[styles.track, { backgroundColor: theme.elevated }]}
    >
      <Animated.View style={[styles.thumb, { backgroundColor: theme.card, width: itemWidth }, thumbStyle]} />
      {options.map((option) => (
        <PressableScale
          key={option.value}
          accessibilityRole="tab"
          accessibilityState={{ selected: option.value === value }}
          onPress={() => onChange(option.value)}
          style={styles.option}
        >
          <Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={[styles.label, { color: option.value === value ? theme.text : theme.subText }]}>
            {option.label}
          </Text>
        </PressableScale>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { borderRadius: radius.md, flexDirection: "row", padding: 4 },
  thumb: { borderRadius: 14, bottom: 4, left: 4, position: "absolute", top: 4 },
  option: { alignItems: "center", flex: 1, justifyContent: "center", minHeight: 44, paddingHorizontal: 6 },
  label: { fontSize: 14, fontWeight: "700" },
});
