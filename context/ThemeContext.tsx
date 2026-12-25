import { createContext, type ReactNode, useContext, useEffect, useState } from "react";

import { type AppTheme, darkTheme, lightTheme } from "@/theme";

import { useAuth } from "@/context/AuthContext";

type ThemeContextValue = {
  dark: boolean;
  setDark: (dark: boolean | null) => void;
  theme: AppTheme;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export const ThemeProvider = ({ children }: { children: ReactNode }) => {
  const { userData } = useAuth();

  const [darkOverride, setDarkOverride] = useState<boolean | null>(null);

  useEffect(() => {
    setDarkOverride(null);
  }, [userData?.email]);

  const dark = darkOverride ?? Boolean(userData?.darkMode);

  const theme = dark ? darkTheme : lightTheme;

  useEffect(() => {
    if (typeof document === "undefined") {
      return;
    }

    const colorScheme = dark ? "dark" : "only light";
    const themedElements = [
      document.documentElement,
      document.body,
      document.getElementById("root"),
    ];

    themedElements.forEach((element) => {
      element?.style.setProperty("color-scheme", colorScheme, "important");
      element?.style.setProperty(
        "background-color",
        theme.background,
        "important",
      );
    });

    document
      .querySelector('meta[name="color-scheme"]')
      ?.setAttribute("content", colorScheme);
  }, [dark, theme.background]);

  return (
    <ThemeContext.Provider
      value={{
        dark,

        setDark: setDarkOverride,

        theme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);

  if (!context) {
    throw new Error("useTheme must be used inside ThemeProvider");
  }

  return context;
};
