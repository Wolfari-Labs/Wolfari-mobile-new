import AsyncStorage from "@react-native-async-storage/async-storage";
import { vars } from "nativewind";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from "react";
import { useColorScheme, useWindowDimensions, View, type StyleProp, type ViewStyle } from "react-native";
import { ReduceMotion, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { channels, dark, light, type Palette } from "./tokens";

export type ThemePreference = "light" | "dark" | "system";
type ThemeValue = {
  scheme: "light" | "dark";
  colors: Palette;
  /** The CSS variables behind the Tailwind colours. Re-apply them inside portals (Modal on web). */
  vars: ReturnType<typeof vars>;
  preference: ThemePreference;
  setPreference(preference: ThemePreference): void;
  /** True in the dark copy of a page that is shown while the theme changes. */
  arriving: boolean;
};

/** Centre of the change, in window points, and the radius that covers the window. */
export type Spot = { x: number; y: number; radius: number };
type Host = { begin: (spot: Spot) => Promise<void>; end: () => void };
type ThemeChange = {
  /** How much of the window is night while the theme changes, 0 to 1. */
  share: SharedValue<number>;
  register: (host: Host) => () => void;
  /** Chooses a theme and lets night spread from `origin`, or draw back into it. */
  change: (preference: ThemePreference, origin: { x: number; y: number }) => void;
};

const STORAGE_KEY = "wolfari.theme";
const ThemeContext = createContext<ThemeValue | null>(null);
export const ThemeChangeContext = createContext<ThemeChange>(undefined as never);
export const useThemeChange = () => useContext(ThemeChangeContext).change;

const CHANGE_MS = 620;
/** Longest wait for a page to draw its dark copy or its new colours. */
const PATIENCE_MS = 600;
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const frames = () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

/** Night sets off at an even pace; day comes back fast, then settles. */
function nightfall(t: number) {
  "worklet";
  return 0.35 * t + 0.65 * (1 - Math.pow(1 - t, 2.2));
}
function daybreak(t: number) {
  "worklet";
  return 1 - Math.pow(1 - t, 2);
}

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

  /** Keeps the old colours under the copies while the theme changes. */
  const [held, setHeld] = useState<"light" | "dark">();
  const schemeOf = (value: ThemePreference) => (value === "system" ? (system === "dark" ? "dark" : "light") : value);
  const scheme = held ?? schemeOf(preference);
  const { width, height } = useWindowDimensions();
  const share = useSharedValue(0);
  const hosts = useRef(new Set<Host>());
  const turn = useRef(0);
  /** Set during a change; resolves once the copies cover the screen. */
  const covered = useRef<Promise<void> | undefined>(undefined);
  const painted = useRef<(() => void) | undefined>(undefined);
  useEffect(() => {
    painted.current?.();
  }, [scheme]);

  const register = useCallback((host: Host) => {
    hosts.current.add(host);
    return () => void hosts.current.delete(host);
  }, []);
  function choose(next: ThemePreference) {
    setPreferenceState(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => undefined);
  }
  /** Repaints the pages under the copies and resolves once that is done. */
  async function repaint(from: "light" | "dark", to: "light" | "dark", apply: () => void) {
    const done = from === to ? undefined : new Promise<void>((resolve) => (painted.current = resolve));
    apply();
    await Promise.race([done, pause(PATIENCE_MS)]);
    await frames();
  }
  async function change(next: ThemePreference, origin: { x: number; y: number }) {
    const to = schemeOf(next);
    if (!covered.current && to === scheme) return choose(next);
    const mine = ++turn.current;
    // The dark copy always lies over the light page. A press during a change only turns it round.
    covered.current ??= (async () => {
      const radius = 120 + Math.hypot(Math.max(origin.x, width - origin.x), Math.max(origin.y, height - origin.y));
      share.set(scheme === "dark" ? 1 : 0);
      setHeld(scheme);
      await Promise.race([Promise.all([...hosts.current].map((host) => host.begin({ ...origin, radius }))), pause(PATIENCE_MS)]);
      await frames();
      if (scheme === "dark") await repaint("dark", "light", () => setHeld("light"));
    })();
    choose(next);
    await covered.current;
    if (turn.current !== mine) return;
    const end = to === "dark" ? 1 : 0;
    await new Promise<void>((resolve) => {
      const duration = CHANGE_MS * Math.max(0.35, Math.abs(end - share.get()));
      share.set(
        withTiming(end, { duration, easing: end ? nightfall : daybreak, reduceMotion: ReduceMotion.Never }, () => {
          "worklet";
          scheduleOnRN(resolve);
        }),
      );
    });
    if (turn.current !== mine) return;
    await repaint("light", to, () => setHeld(undefined));
    if (turn.current !== mine) return;
    covered.current = undefined;
    hosts.current.forEach((host) => host.end());
  }
  const latest = useRef(change);
  useEffect(() => {
    latest.current = change;
  });
  const themeChange = useMemo<ThemeChange>(
    () => ({ share, register, change: (next, origin) => void latest.current(next, origin) }),
    [register, share],
  );
  const value = useMemo<ThemeValue>(
    () => ({
      scheme,
      colors: scheme === "dark" ? dark : light,
      vars: scheme === "dark" ? darkVars : lightVars,
      preference,
      arriving: false,
      setPreference(next) {
        setPreferenceState(next);
        AsyncStorage.setItem(STORAGE_KEY, next).catch(() => undefined);
      },
    }),
    [scheme, preference],
  );

  return (
    <ThemeContext.Provider value={value}>
      <ThemeChangeContext.Provider value={themeChange}>
        <View style={[{ flex: 1 }, value.vars]}>{children}</View>
      </ThemeChangeContext.Provider>
    </ThemeContext.Provider>
  );
}

/** Dark colours for the copy of a page shown while the theme changes. */
export function NightProvider({ style, children }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  const theme = useTheme();
  const value = useMemo<ThemeValue>(() => ({ ...theme, scheme: "dark", colors: dark, vars: darkVars, arriving: true }), [theme]);
  return (
    <ThemeContext.Provider value={value}>
      <View style={[style, darkVars]}>{children}</View>
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme must be used inside ThemeProvider");
  return value;
}
