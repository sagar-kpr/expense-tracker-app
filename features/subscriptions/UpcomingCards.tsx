import { useRouter } from "expo-router";
import { useId } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown, LinearTransition, ZoomIn } from "react-native-reanimated";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";

import { useTheme } from "@/context/ThemeContext";
import BrandTile, { getBrand } from "@/features/subscriptions/BrandTile";
import { getDueText } from "@/features/subscriptions/dueText";
import type { Upcoming } from "@/features/subscriptions/usePayBill";
import { radius } from "@/theme";
import { AnimatedMoney, PressableScale, ProgressBar } from "@/ui";
import { formatDay } from "@/utils/dates";

const LABEL = { subscription: "Next subscription", loan: "Next loan EMI", bill: "Next bill" } as const;
const SOON_DAYS = 3;

/** The next subscription and the next loan. With neither, the next bills. Overdue ones are shown elsewhere. */
export const getNextCards = (upcoming: Upcoming[]) => {
  const ahead = upcoming.filter(({ days }) => days >= 0);
  const next = (["subscription", "loan"] as const).flatMap((kind) => ahead.find(({ bill }) => bill.kind === kind) ?? []);

  return next.length > 0 ? next : ahead.slice(0, 2);
};

function UpcomingCard({ item, index, wide, hidden }: { item: Upcoming; index: number; wide: boolean; hidden: boolean }) {
  const router = useRouter();
  const { theme } = useTheme();
  const glow = `glow${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const { bill, days, due } = item;
  const { color } = getBrand(bill.name, bill.kind, theme);
  const [badge, badgeText] = days <= SOON_DAYS ? [theme.warningSoft, theme.warning] : [theme.elevated, theme.subText];
  const total = bill.instalments || 0;
  const paid = bill.instalmentsPaid || 0;
  const delay = 90 + index * 110;

  return (
    <Animated.View entering={FadeInDown.delay(delay).springify().damping(18).stiffness(150)} layout={LinearTransition.springify().damping(22).stiffness(190)} style={styles.slot}>
      <PressableScale
        accessibilityHint="Opens its page"
        accessibilityLabel={`${LABEL[bill.kind || "bill"]}: ${bill.name}, ${getDueText(days)}`}
        onPress={() => router.push({ pathname: "/subscription", params: { id: bill.id } })}
        scaleTo={0.96}
        style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border, shadowColor: theme.shadow }]}
      >
        <Animated.View entering={FadeIn.delay(delay + 120).duration(600)} pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clip]}>
          <Svg height="100%" width="100%">
            <Defs>
              <RadialGradient cx="0%" cy="0%" id={glow} r="95%">
                <Stop offset="0" stopColor={color} stopOpacity={0.2} />
                <Stop offset="1" stopColor={color} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect fill={`url(#${glow})`} height="100%" width="100%" />
          </Svg>
        </Animated.View>
        <View style={styles.top}>
          <Animated.View entering={ZoomIn.delay(delay + 100).springify().damping(13).stiffness(170)}>
            <BrandTile kind={bill.kind} name={bill.name} size={42} />
          </Animated.View>
          <Animated.View entering={FadeIn.delay(delay + 260).duration(300)} style={[styles.badge, { backgroundColor: badge }]}>
            <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={[styles.badgeText, { color: badgeText }]}>{days === 0 ? "Today" : days === 1 ? "1 day" : `${days} days`}</Text>
          </Animated.View>
        </View>
        <View style={wide ? styles.wide : null}>
          <View style={styles.text}>
            <Text numberOfLines={1} style={[styles.label, { color: theme.subText }]}>{LABEL[bill.kind || "bill"]}</Text>
            <Text numberOfLines={1} style={[styles.name, { color: theme.text }]}>{bill.name}</Text>
          </View>
          <AnimatedMoney hidden={hidden} style={[styles.amount, { color: theme.text }]} value={bill.amount} />
        </View>
        <View style={styles.foot}>
          {total ? <ProgressBar color={color} delay={delay + 250} height={6} label={`${paid} of ${total} EMIs paid`} progress={paid / total} trackColor={theme.elevated} /> : null}
          <View style={styles.footRow}>
            <Text style={[styles.label, { color: theme.subText }]}>{formatDay(due)}</Text>
            {total ? <Text style={[styles.label, { color: theme.subText }]}>{paid} of {total}</Text> : null}
          </View>
        </View>
      </PressableScale>
    </Animated.View>
  );
}

export default function UpcomingCards({ items, hidden }: { items: Upcoming[]; hidden: boolean }) {
  return (
    <View style={styles.pair}>
      {items.map((item, index) => <UpcomingCard key={item.bill.id} hidden={hidden} index={index} item={item} wide={items.length === 1} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: "row", gap: 12 },
  slot: { flex: 1, minWidth: 0 },
  card: { borderRadius: radius.lg, borderWidth: 1, elevation: 2, flexGrow: 1, gap: 14, padding: 15, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.07, shadowRadius: 16 },
  clip: { borderRadius: radius.lg - 1, overflow: "hidden" },
  top: { alignItems: "flex-start", flexDirection: "row", gap: 6, justifyContent: "space-between" },
  badge: { borderRadius: radius.pill, flexShrink: 1, paddingHorizontal: 8, paddingVertical: 5 },
  badgeText: { fontSize: 12, fontWeight: "800" },
  wide: { alignItems: "flex-end", flexDirection: "row", gap: 12, justifyContent: "space-between" },
  text: { flexShrink: 1, gap: 2, minWidth: 0 },
  label: { fontSize: 12, fontVariant: ["tabular-nums"], fontWeight: "600", lineHeight: 17 },
  name: { fontSize: 16, fontWeight: "800" },
  amount: { fontSize: 21, fontWeight: "800", letterSpacing: -0.6, marginTop: 3 },
  foot: { gap: 8, marginTop: "auto" },
  footRow: { flexDirection: "row", gap: 8, justifyContent: "space-between" },
});
