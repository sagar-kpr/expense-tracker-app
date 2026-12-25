import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";

import { useTheme } from "@/context/ThemeContext";
import type { AppTheme } from "@/theme";
import { type IconName, IconTile } from "@/ui";

type Kind = "subscription" | "loan";
const LOGOS: [RegExp, IconName, string | null][] = [
  [/apple|icloud/i, "logo-apple", null],
  [/youtube/i, "logo-youtube", "#E5342B"],
  [/google/i, "logo-google", "#3B7DED"],
  [/amazon|prime/i, "logo-amazon", "#E08A00"],
  [/microsoft|office/i, "logo-microsoft", "#2878E3"],
  [/linkedin/i, "logo-linkedin", "#2878E3"],
  [/playstation/i, "logo-playstation", "#2878E3"],
  [/xbox/i, "logo-xbox", "#159665"],
];
const COLORS: [RegExp, string][] = [[/netflix/i, "#E5342B"], [/spotify/i, "#159665"], [/hotstar/i, "#2878E3"], [/zee5|canva/i, "#7152F3"]];
const FALLBACK = ["#159665", "#2878E3", "#C98200", "#D9468E", "#7152F3", "#0E8FA3"];

/** Colour and logo of a company. Unknown names always get the same colour. */
export const getBrand = (name: string, kind: Kind | undefined, theme: AppTheme): { color: string; icon?: IconName } => {
  if (kind === "loan") return { color: theme.warning, icon: "business" };

  const logo = LOGOS.find(([pattern]) => pattern.test(name));
  if (logo) return { color: logo[2] || theme.text, icon: logo[1] };

  const sum = [...name].reduce((total, letter) => total + letter.charCodeAt(0), 0);
  return { color: COLORS.find(([pattern]) => pattern.test(name))?.[1] || FALLBACK[sum % FALLBACK.length] };
};

/** Logo of a known company, or its first letter. Loans show a bank. */
export default function BrandTile({ name, kind, size = 46 }: { name: string; kind?: Kind; size?: number }) {
  const { theme } = useTheme();
  const { color, icon } = getBrand(name, kind, theme);
  const letter = name.match(/[a-z0-9]/i)?.[0].toUpperCase();
  if (icon) return <IconTile color={color} icon={icon} size={size} />;

  return (
    <View aria-hidden style={[styles.tile, { backgroundColor: `${color}22`, borderRadius: size * 0.34, height: size, width: size }]}>
      {letter ? <Text allowFontScaling={false} style={{ color, fontSize: size * 0.44, fontWeight: "800" }}>{letter}</Text> : <Ionicons color={color} name="repeat" size={size * 0.46} />}
    </View>
  );
}

const styles = StyleSheet.create({ tile: { alignItems: "center", justifyContent: "center" } });
