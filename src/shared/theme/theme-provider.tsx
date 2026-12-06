import AsyncStorage from "@react-native-async-storage/async-storage";
import { vars } from "nativewind";
import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from "react";
import { useColorScheme, View } from "react-native";

import { channels, dark, light, type Palette } from "./tokens";

export type ThemePreference = "light" | "dark" | "system";
type ThemeValue = {
  scheme: "light" | "dark";
  colors: Palette;
  /** The CSS variables behind the Tailwind colours. Re-apply them inside portals (Modal on web). */
  vars: ReturnType<typeof vars>;
  preference: ThemePreference;
  setPreference(preference: ThemePreference): void;
};

const STORAGE_KEY = "wolfari.theme";
const ThemeContext = createContext<ThemeValue | null>(null);

const kebab = (key: string) => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
function cssVars(palette: Palette) {
  return vars(Object.fromEntries(Object.entries(palette).map(([key, hex]) => [`--${kebab(key)}`, channels(hex)])));
}
const lightVars = cssVars(light);
const darkVars = cssVars(dark);

/** Light/dark from the Settings "Giao diện" choice, remembered on this device (same as the web). */
export function ThemeProvider({ children }: PropsWithChildren) {
  const system = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>("system");

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (saved === "light" || saved === "dark" || saved === "system") setPreferenceState(saved);
      })
      .catch(() => undefined);
  }, []);

  const scheme = preference === "system" ? (system === "dark" ? "dark" : "light") : preference;
  const value = useMemo<ThemeValue>(
    () => ({
      scheme,
      colors: scheme === "dark" ? dark : light,
      vars: scheme === "dark" ? darkVars : lightVars,
      preference,
      setPreference(next) {
        setPreferenceState(next);
        AsyncStorage.setItem(STORAGE_KEY, next).catch(() => undefined);
      },
    }),
    [scheme, preference],
  );

  return (
    <ThemeContext.Provider value={value}>
      <View style={[{ flex: 1 }, value.vars]}>{children}</View>
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme must be used inside ThemeProvider");
  return value;
}
