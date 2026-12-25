import { createContext, type ReactNode, useContext } from "react";
import Animated, { Extrapolation, interpolate, type SharedValue, useAnimatedStyle } from "react-native-reanimated";

export const ScrollContext = createContext<SharedValue<number> | null>(null);

/** Shrinks and fades its content as the screen scrolls past it. */
export function ShrinkOnScroll({ children, distance = 220 }: { children: ReactNode; distance?: number }) {
  const scrollY = useContext(ScrollContext);
  const style = useAnimatedStyle(() => {
    const y = scrollY?.value ?? 0;

    return {
      opacity: interpolate(y, [0, distance * 0.5, distance], [1, 0.95, 0.25], Extrapolation.CLAMP),
      transform: [
        { translateY: interpolate(y, [0, distance], [0, distance * 0.28], Extrapolation.CLAMP) },
        { scale: interpolate(y, [-120, 0, distance], [1.04, 1, 0.88], Extrapolation.CLAMP) },
      ],
    };
  });

  return <Animated.View style={style}>{children}</Animated.View>;
}
