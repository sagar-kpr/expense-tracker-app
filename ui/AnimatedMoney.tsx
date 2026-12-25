import { type ComponentProps, useEffect, useRef, useState } from "react";
import { useReducedMotion } from "react-native-reanimated";

import MoneyText from "@/components/MoneyText";
import { motion } from "@/theme";

/** Counts to the new amount, so a changed balance is noticeable. */
export default function AnimatedMoney({ value, hidden, ...props }: ComponentProps<typeof MoneyText>) {
  const reducedMotion = useReducedMotion();
  const [shown, setShown] = useState(reducedMotion ? value : 0);
  const shownRef = useRef(shown);

  useEffect(() => {
    const from = shownRef.current;

    if (hidden || reducedMotion || from === value) {
      shownRef.current = value;
      setShown(value);
      return;
    }

    const startedAt = Date.now();
    let frame = 0;
    let lastUpdate = 0;
    const step = () => {
      const now = Date.now();

      // About 30 updates a second looks the same and halves the text layout work.
      if (now - lastUpdate < 30 && now - startedAt < motion.countMs) {
        frame = requestAnimationFrame(step);
        return;
      }
      lastUpdate = now;

      const progress = Math.min((now - startedAt) / motion.countMs, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = progress === 1 ? value : Math.round(from + (value - from) * eased);

      shownRef.current = next;
      setShown(next);

      if (progress < 1) {
        frame = requestAnimationFrame(step);
      }
    };

    frame = requestAnimationFrame(step);

    return () => cancelAnimationFrame(frame);
  }, [hidden, reducedMotion, value]);

  return <MoneyText {...props} hidden={hidden} value={shown} />;
}
