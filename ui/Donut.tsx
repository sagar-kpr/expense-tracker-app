import { type ReactNode, useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { Easing, type SharedValue, useAnimatedProps, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import Svg, { Circle, G } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { motion } from "@/theme";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export type DonutSegment = { key: string; value: number; color: string };

type SegmentProps = {
  segment: DonutSegment;
  start: number;
  share: number;
  size: number;
  strokeWidth: number;
  progress: SharedValue<number>;
  dimmed: boolean;
  dimOpacity: number;
  active: boolean;
};

function Segment({ segment, start, share, size, strokeWidth, progress, dimmed, dimOpacity, active }: SegmentProps) {
  const focus = useSharedValue(1);
  const grow = useSharedValue(0);

  useEffect(() => {
    focus.value = withTiming(dimmed ? dimOpacity : 1, { duration: 200 });
    grow.value = withSpring(active ? 1 : 0, motion.settle);
  }, [active, dimOpacity, dimmed, focus, grow]);

  const r = (size - strokeWidth - 8) / 2;
  const circumference = 2 * Math.PI * r;
  const gap = share < 1 ? 3 : 0;
  const animatedProps = useAnimatedProps(() => {
    // Segments draw one after another, as a single sweep.
    const drawn = Math.min(Math.max(progress.value - start, 0), share);

    return {
      strokeOpacity: focus.value,
      strokeWidth: strokeWidth + grow.value * 7,
      strokeDasharray: [Math.max(drawn * circumference - gap, 0), circumference],
    };
  });

  return (
    <AnimatedCircle
      animatedProps={animatedProps}
      cx={size / 2}
      cy={size / 2}
      fill="none"
      r={r}
      stroke={segment.color}
      strokeDashoffset={-start * circumference}
    />
  );
}

type Props = {
  segments: DonutSegment[];
  size?: number;
  strokeWidth?: number;
  trackColor: string;
  children?: ReactNode;
  selectedKey?: string | null;
  /** Opacity of the segments that are not selected. */
  dimOpacity?: number;
  onSelect?: (key: string | null) => void;
};

export default function Donut({ segments, size = 190, strokeWidth = 20, trackColor, children, selectedKey = null, dimOpacity = 0.25, onSelect }: Props) {
  const progress = useSharedValue(0);
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  const signature = segments.map((segment) => `${segment.key}:${segment.value}`).join("|");

  useEffect(() => {
    progress.value = 0;
    progress.value = withTiming(1, { duration: motion.progressMs, easing: Easing.inOut(Easing.cubic) });
  }, [progress, signature]);

  const arcs = segments.map((segment, index) => ({
    segment,
    share: total > 0 ? segment.value / total : 0,
    start: total > 0 ? segments.slice(0, index).reduce((sum, item) => sum + item.value, 0) / total : 0,
  }));

  const selectAt = (x: number, y: number) => {
    const dx = x - size / 2;
    const dy = y - size / 2;
    const distance = Math.hypot(dx, dy);
    const turn = (Math.atan2(dy, dx) / (Math.PI * 2) + 1.25) % 1;
    const hit = distance > size / 2 - strokeWidth * 2 && distance < size / 2 + 10 ? arcs.find((arc) => turn >= arc.start && turn < arc.start + arc.share) : undefined;

    onSelect?.(hit && hit.segment.key !== selectedKey ? hit.segment.key : null);
  };
  const tap = Gesture.Tap().onEnd((event) => {
    scheduleOnRN(selectAt, event.x, event.y);
  });

  return (
    <GestureDetector gesture={tap}>
    <View style={{ alignSelf: "center", height: size, width: size }}>
      <Svg height={size} width={size}>
        <Circle cx={size / 2} cy={size / 2} fill="none" r={(size - strokeWidth - 8) / 2} stroke={trackColor} strokeWidth={strokeWidth} />
        <G transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          {arcs.map((arc) => (
            <Segment key={arc.segment.key} {...arc} dimOpacity={dimOpacity} active={arc.segment.key === selectedKey} dimmed={selectedKey !== null && arc.segment.key !== selectedKey} progress={progress} size={size} strokeWidth={strokeWidth} />
          ))}
        </G>
      </Svg>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center, { padding: strokeWidth + 12 }]}>
        {children}
      </View>
    </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({ center: { alignItems: "center", justifyContent: "center" } });
