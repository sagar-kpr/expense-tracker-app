import { useEffect, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, { Easing, FadeInDown, FadeOutUp, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";

const rise = (delay: number) => FadeInDown.delay(delay).springify().damping(18).stiffness(150);

function Word({ word, color, fontSize }: { word: string; color: string; fontSize: number }) {
  const [width, setWidth] = useState(0);
  const draw = useSharedValue(0);

  useEffect(() => {
    if (width > 0) draw.value = withDelay(180, withTiming(1, { duration: 480, easing: Easing.out(Easing.cubic) }));
  }, [draw, width]);

  // The line grows from its left end.
  const lineStyle = useAnimatedStyle(() => ({ opacity: draw.value > 0 ? 1 : 0, transform: [{ translateX: (width * (draw.value - 1)) / 2 }, { scaleX: Math.max(draw.value, 0.001) }] }));

  return (
    <Animated.View entering={FadeInDown.duration(320).easing(Easing.out(Easing.cubic))} exiting={FadeOutUp.duration(160)} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <Text allowFontScaling={false} style={[styles.text, { color, fontSize, lineHeight: fontSize * 1.16 }]}>{word}</Text>
      <Animated.View style={[styles.line, { backgroundColor: color, width }, lineStyle]} />
    </Animated.View>
  );
}

/** Headline whose last word follows the category lit up in the ring. */
export default function CyclingHeadline({ word, color }: { word: string; color: string }) {
  const { width } = useWindowDimensions();
  // Sized so the longest word, "shopping", stays on one line.
  const fontSize = Math.min(Math.max((Math.min(width, 520) - 48) / 9.2, 26), 42);
  const text = [styles.text, { fontSize, lineHeight: fontSize * 1.16 }];

  return (
    <View accessible accessibilityLabel="Know what you spend on" accessibilityRole="header" style={{ minHeight: fontSize * 2.5 }}>
      <Animated.Text allowFontScaling={false} entering={rise(120)} style={text}>Know what you</Animated.Text>
      <Animated.View entering={rise(200)} style={styles.row}>
        <Text allowFontScaling={false} style={text}>spend on </Text>
        <Word key={word} color={color} fontSize={fontSize} word={word} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  text: { color: "#FFFFFF", fontWeight: "800", letterSpacing: -1.4 },
  row: { flexDirection: "row" },
  line: { borderRadius: 3, height: 5, marginTop: 1 },
});
