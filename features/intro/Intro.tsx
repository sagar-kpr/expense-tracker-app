import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, { Easing, Extrapolation, interpolate, type SharedValue, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import Svg, { Circle, Line, Path } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { useIntro } from "@/store/useIntro";
import { LOGO } from "@/ui/Logo";

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export const INTRO_BACKGROUND = "#0A2E26";
const GLOW = "#3EE0B0";
const SEEN_KEY = "intro_seen";
const NAME = "Expense Tracker";
/** Logo units per screen pixel. The logo is 128 px wide. */
const UNIT = 226 / 128;
const STAGE = { width: 340, height: 400 };
const VIEW = { x: 201 - (STAGE.width * UNIT) / 2, y: 215 - 110 * UNIT, width: STAGE.width * UNIT, height: STAGE.height * UNIT };

// A spending line that climbs across the screen and becomes the logo's tail.
const TRAIL: [number, number][] = [[-86, 690], [-10, 590], [60, 640], [140, 480], [215, 545], [289, 410], [289, 297]];
const TRAIL_PATH = TRAIL.map(([x, y], index) => `${index ? "L" : "M"}${x} ${y}`).join(" ");
const DISTANCES = TRAIL.reduce<number[]>((all, [x, y], index) => [...all, index ? all[index - 1] + Math.hypot(x - TRAIL[index - 1][0], y - TRAIL[index - 1][1]) : 0], []);
const TRAIL_LENGTH = DISTANCES[DISTANCES.length - 1];
const STOPS = DISTANCES.map((distance) => distance / TRAIL_LENGTH);
const XS = TRAIL.map(([x]) => x);
const YS = TRAIL.map(([, y]) => y);

/** Milliseconds. Returning users get the short version. */
const FULL = { trail: 800, tail: 700, frame: 940, bar: 1160, letters: 1260, end: 2150 };
const SHORT = { trail: 0, tail: 60, frame: 160, bar: 320, letters: 340, end: 900 };

function DrawnPath({ d, length, clock, start, duration, color }: { d: string; length: number; clock: SharedValue<number>; start: number; duration: number; color: string }) {
  const animatedProps = useAnimatedProps(() => {
    const progress = interpolate(clock.value, [start, start + duration], [0, 1], Extrapolation.CLAMP);
    const eased = 1 - Math.pow(1 - progress, 2);

    return { strokeDashoffset: length * (1 - eased), strokeOpacity: progress > 0 ? 1 : 0 };
  });

  return <AnimatedPath animatedProps={animatedProps} d={d} fill="none" stroke={color} strokeDasharray={[length, length]} strokeLinecap="round" strokeWidth={LOGO.stroke} />;
}

function Letter({ letter, clock, start }: { letter: string; clock: SharedValue<number>; start: number }) {
  const style = useAnimatedStyle(() => {
    const progress = interpolate(clock.value, [start, start + 300], [0, 1], Extrapolation.CLAMP);
    // Rises past its place, then settles.
    const lift = progress < 0.7 ? interpolate(progress, [0, 0.7], [34, -4]) : interpolate(progress, [0.7, 1], [-4, 0]);

    return { opacity: Math.min(progress * 3, 1), transform: [{ translateY: lift }] };
  });

  return <Animated.Text allowFontScaling={false} style={[styles.letter, style]}>{letter === " " ? "\u00A0" : letter}</Animated.Text>;
}

function Ripple({ clock, start }: { clock: SharedValue<number>; start: number }) {
  const style = useAnimatedStyle(() => {
    const progress = interpolate(clock.value, [start, start + 900], [0, 1], Extrapolation.CLAMP);

    return { opacity: progress === 0 ? 0 : 0.35 * (1 - progress), transform: [{ scale: 0.4 + progress * 1.5 }] };
  });

  return <Animated.View style={[styles.ripple, style]} />;
}

const BARS = 6;
const BAR_TINTS = ["#17886D", "#3EE0B0", "#0F7D63", "#C9F26B", "#17886D", "#3EE0B0"];

/** A chart bar that grows from the bottom until the row covers the screen. */
function RevealBar({ index, reveal, width, height, color }: { index: number; reveal: SharedValue<number>; width: number; height: number; color: string }) {
  // Uneven starts make the tops read as a rising bar chart.
  const start = [0.16, 0.04, 0.2, 0, 0.12, 0.06][index];
  const tint = useAnimatedStyle(() => ({ transform: [{ translateY: height * (1 - interpolate(reveal.value, [start, start + 0.62], [0, 1], Extrapolation.CLAMP)) }] }));
  const cover = useAnimatedStyle(() => ({ transform: [{ translateY: height * (1 - interpolate(reveal.value, [start + 0.14, start + 0.8], [0, 1], Extrapolation.CLAMP)) }] }));
  const frame = { height, left: index * width, position: "absolute" as const, top: 0, width: width + 1 };

  return (
    <>
      <Animated.View style={[frame, { backgroundColor: BAR_TINTS[index] }, tint]} />
      <Animated.View style={[frame, { backgroundColor: color }, cover]} />
    </>
  );
}

/** Without a reveal colour, the next screen shares the intro background and simply fades in. */
function Scene({ full, ready, revealColor }: { full: boolean; ready: boolean; revealColor: string | null }) {
  const { width, height } = useWindowDimensions();
  const finish = useIntro((state) => state.finish);
  const time = full ? FULL : SHORT;
  const clock = useSharedValue(0);
  const reveal = useSharedValue(0);
  const fade = useSharedValue(1);
  const [played, setPlayed] = useState(false);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    clock.value = withTiming(time.end, { duration: time.end, easing: Easing.linear }, (finished) => {
      if (finished) scheduleOnRN(setPlayed, true);
    });
  }, [clock, time.end]);

  useEffect(() => {
    if (!played || !ready) return;

    // Start the app's entrance just before it is uncovered, so there is no pause.
    const start = setTimeout(finish, revealColor ? 400 : 180);

    reveal.value = withTiming(1, { duration: revealColor ? 640 : 260, easing: Easing.bezier(0.5, 0, 0.2, 1) }, (finished) => {
      if (finished) fade.value = withTiming(0, { duration: 160 }, () => scheduleOnRN(setGone, true));
    });

    return () => clearTimeout(start);
  }, [fade, finish, played, ready, reveal, revealColor]);

  const trailProps = useAnimatedProps(() => {
    const head = interpolate(clock.value, [80, time.trail], [0, 1], Extrapolation.CLAMP);
    const leave = interpolate(clock.value, [time.trail, time.trail + 380], [0, 1], Extrapolation.CLAMP);

    return { strokeDashoffset: TRAIL_LENGTH * (1 - head - leave), strokeOpacity: full && head > 0 && leave < 1 ? 1 : 0 };
  });
  const glowProps = useAnimatedProps(() => {
    const head = interpolate(clock.value, [80, time.trail], [0, 1], Extrapolation.CLAMP);
    const leave = interpolate(clock.value, [time.trail, time.trail + 380], [0, 1], Extrapolation.CLAMP);

    return { strokeDashoffset: TRAIL_LENGTH * (1 - head - leave), strokeOpacity: full && head > 0 && leave < 1 ? 0.18 : 0 };
  });
  const dotProps = useAnimatedProps(() => {
    const head = interpolate(clock.value, [80, time.trail], [0, 1], Extrapolation.CLAMP);

    return { cx: interpolate(head, STOPS, XS), cy: interpolate(head, STOPS, YS), opacity: full && head > 0 && head < 1 ? 1 : 0 };
  });
  const gridStyle = useAnimatedStyle(() => ({ opacity: interpolate(clock.value, [0, 300, time.trail + 300, time.trail + 800], [0, 1, 1, 0.35], Extrapolation.CLAMP) }));
  const stageStyle = useAnimatedStyle(() => ({ opacity: interpolate(reveal.value, [0.25, 0.6], [1, 0], Extrapolation.CLAMP), transform: [{ scale: 1 + reveal.value * 0.18 }] }));
  const rootStyle = useAnimatedStyle(() => ({ opacity: fade.value }));

  if (gone) return null;

  return (
    <Animated.View accessibilityLabel="Expense Tracker is opening" accessible style={[StyleSheet.absoluteFill, styles.root, rootStyle]}>
      <Animated.View style={[StyleSheet.absoluteFill, gridStyle]}>
        <Svg height="100%" width="100%">
          {Array.from({ length: 9 }, (_, index) => <Line key={`h${index}`} stroke={GLOW} strokeOpacity={0.06} strokeWidth={1} x1="0" x2="100%" y1={`${(index + 1) * 10}%`} y2={`${(index + 1) * 10}%`} />)}
          {Array.from({ length: 5 }, (_, index) => <Line key={`v${index}`} stroke={GLOW} strokeOpacity={0.045} strokeWidth={1} x1={`${(index + 1) * 16.6}%`} x2={`${(index + 1) * 16.6}%`} y1="0" y2="100%" />)}
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.stage, { left: (width - STAGE.width) / 2, top: height / 2 - 140 }, stageStyle]}>
        <Ripple clock={clock} start={time.bar} />
        <Ripple clock={clock} start={time.bar + 180} />
        <Svg height={STAGE.height} viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`} width={STAGE.width}>
          <AnimatedPath animatedProps={glowProps} d={TRAIL_PATH} fill="none" stroke={GLOW} strokeDasharray={[TRAIL_LENGTH, TRAIL_LENGTH]} strokeLinecap="round" strokeLinejoin="round" strokeWidth={26} />
          <AnimatedPath animatedProps={trailProps} d={TRAIL_PATH} fill="none" stroke={GLOW} strokeDasharray={[TRAIL_LENGTH, TRAIL_LENGTH]} strokeLinecap="round" strokeLinejoin="round" strokeWidth={9} />
          <AnimatedCircle animatedProps={dotProps} fill="#FFFFFF" r={12} stroke={GLOW} strokeOpacity={0.4} strokeWidth={12} />
          <DrawnPath clock={clock} color="#FFFFFF" d={LOGO.frame} duration={full ? 420 : 300} length={400} start={time.frame} />
          <DrawnPath clock={clock} color="#FFFFFF" d={LOGO.bar} duration={180} length={76} start={time.bar} />
          <Circle cx={204} cy={196} fill={INTRO_BACKGROUND} r={23} />
          <DrawnPath clock={clock} color={GLOW} d={LOGO.tail} duration={full ? 340 : 260} length={184} start={time.tail} />
        </Svg>
        <View style={styles.name}>
          {[...NAME].map((letter, index) => <Letter key={index} clock={clock} letter={letter} start={time.letters + index * (full ? 32 : 14)} />)}
        </View>
      </Animated.View>
      {revealColor ? Array.from({ length: BARS }, (_, index) => <RevealBar key={index} color={revealColor} height={height} index={index} reveal={reveal} width={width / BARS} />) : null}
    </Animated.View>
  );
}

/** Opening animation. It also covers loading, so the app never shows a blank screen. */
export default function Intro({ ready, revealColor }: { ready: boolean; revealColor: string | null }) {
  const reducedMotion = useReducedMotion();
  const finish = useIntro((state) => state.finish);
  const [seen, setSeen] = useState<boolean | null>(null);
  const [skipped, setSkipped] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(SEEN_KEY)
      .then((value) => {
        setSeen(value === "true");
        return AsyncStorage.setItem(SEEN_KEY, "true");
      })
      .catch(() => setSeen(true));
  }, []);

  useEffect(() => {
    if (reducedMotion && ready) {
      finish();
      setSkipped(true);
    }
  }, [finish, ready, reducedMotion]);

  if (skipped) return null;
  if (seen === null || reducedMotion) {
    return <View style={[StyleSheet.absoluteFill, styles.root]}><Text style={styles.assistive}>Expense Tracker</Text></View>;
  }

  return <Scene full={!seen} ready={ready} revealColor={revealColor} />;
}

const styles = StyleSheet.create({
  root: { backgroundColor: INTRO_BACKGROUND, overflow: "hidden", zIndex: 100 },
  stage: { height: STAGE.height, position: "absolute", width: STAGE.width },
  ripple: { borderColor: GLOW, borderRadius: 120, borderWidth: 2, height: 240, left: 50, position: "absolute", top: -10, width: 240 },
  name: { flexDirection: "row", justifyContent: "center", left: 0, overflow: "hidden", paddingBottom: 6, paddingTop: 6, position: "absolute", right: 0, top: 192 },
  letter: { color: "#FFFFFF", fontSize: 29, fontWeight: "800", letterSpacing: -0.6 },
  assistive: { opacity: 0 },
});
