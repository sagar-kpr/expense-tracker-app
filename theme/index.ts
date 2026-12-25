export type AppTheme = {
  background: string;
  card: string;
  elevated: string;
  text: string;
  subText: string;
  border: string;
  primary: string;
  primarySoft: string;
  onPrimary: string;
  danger: string;
  dangerSoft: string;
  warning: string;
  warningSoft: string;
  hero: readonly [string, string];
  accent: string;
  shadow: string;
};

export const lightTheme: AppTheme = {
  background: "#F4F6F3",
  card: "#FFFFFF",
  elevated: "#EBEFEA",
  text: "#10201B",
  subText: "#5F6E68",
  border: "#E1E7E2",
  primary: "#0F7D63",
  primarySoft: "#DDF1EA",
  onPrimary: "#FFFFFF",
  danger: "#CF3D3D",
  dangerSoft: "#FBE7E5",
  warning: "#A86400",
  warningSoft: "#FBEFD9",
  hero: ["#0A2E26", "#11705A"],
  accent: "#C9F26B",
  shadow: "#0A2E26",
};

export const darkTheme: AppTheme = {
  background: "#0A0F0D",
  card: "#131A17",
  elevated: "#1C2521",
  text: "#F1F6F3",
  subText: "#9BABA4",
  border: "#25302B",
  primary: "#17886D",
  primarySoft: "#14332A",
  onPrimary: "#FFFFFF",
  danger: "#FF8078",
  dangerSoft: "#3A1D1B",
  warning: "#F1B65A",
  warningSoft: "#352813",
  hero: ["#0D3A30", "#0F5F4C"],
  accent: "#C9F26B",
  shadow: "#000000",
};

export const radius = { sm: 12, md: 18, lg: 24, xl: 30, pill: 999 } as const;

/** One motion language for the whole app. */
export const motion = {
  press: { damping: 18, stiffness: 320, mass: 0.6 },
  settle: { damping: 20, stiffness: 180, mass: 0.8 },
  sheet: { damping: 26, stiffness: 240, mass: 0.9 },
  progressMs: 900,
  countMs: 700,
  stagger: 55,
} as const;
