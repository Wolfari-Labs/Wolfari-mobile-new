/**
 * Design tokens mirrored from web-new (src/styles/index.css). Keep names identical to the web so a
 * value can be looked up on either side. Tailwind classes read the same values through CSS variables
 * declared in global.css; use these objects only where a raw value is needed (icons, gradients, SVG).
 */
export type Palette = {
  background: string;
  surface: string;
  surfaceMuted: string;
  surfaceSunken: string;
  foreground: string;
  mutedForeground: string;
  border: string;
  input: string;
  ink: string;
  primary: string;
  primaryHover: string;
  primaryForeground: string;
  primarySoft: string;
  primarySoftForeground: string;
  accent: string;
  accentSoft: string;
  accentSoftForeground: string;
  sun: string;
  sunSoft: string;
  sunSoftForeground: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  info: string;
  infoSoft: string;
};

export const light: Palette = {
  background: "#fbfaf7",
  surface: "#ffffff",
  surfaceMuted: "#f3f1ec",
  surfaceSunken: "#ebe8e1",
  foreground: "#1b1f24",
  mutedForeground: "#586270",
  border: "#e2ddd3",
  input: "#d6d0c4",
  ink: "#0f3a45",
  primary: "#0c7560",
  primaryHover: "#095e4d",
  primaryForeground: "#ffffff",
  primarySoft: "#e1f2ec",
  primarySoftForeground: "#0a5a4a",
  // One action colour: the web's coral accent is not used for actions on mobile.
  accent: "#0c7560",
  accentSoft: "#ffe7cf",
  accentSoftForeground: "#94470a",
  sun: "#f4b740",
  sunSoft: "#fdf1d6",
  sunSoftForeground: "#7a5200",
  success: "#237a4b",
  successSoft: "#e2f3e9",
  warning: "#9a5b00",
  warningSoft: "#fdf0d9",
  danger: "#c0392b",
  dangerSoft: "#fbe6e3",
  info: "#2563a8",
  infoSoft: "#e3edf9",
};

export const dark: Palette = {
  background: "#0e1416",
  surface: "#151d20",
  surfaceMuted: "#1c262a",
  surfaceSunken: "#243035",
  foreground: "#edf1f2",
  mutedForeground: "#a2adb4",
  border: "#2a363a",
  input: "#38474d",
  ink: "#edf1f2",
  primary: "#3cc8a8",
  primaryHover: "#5fd6ba",
  primaryForeground: "#06201a",
  primarySoft: "#133a32",
  primarySoftForeground: "#9fe8d6",
  accent: "#3cc8a8",
  accentSoft: "#3b2a1a",
  accentSoftForeground: "#ffc28a",
  sun: "#f6c35c",
  sunSoft: "#3a2f14",
  sunSoftForeground: "#f6d58a",
  success: "#4cc38a",
  successSoft: "#143222",
  warning: "#f0b44c",
  warningSoft: "#3a2c12",
  danger: "#ff7a6b",
  dangerSoft: "#3d1c19",
  info: "#7cb2f0",
  infoSoft: "#16263a",
};

/** Radii from web-new: sm .5rem, md .75rem, lg 1rem, xl 1.5rem; cards use 22px, spotlight 28px. */
export const radii = { sm: 8, md: 12, lg: 16, card: 22, xl: 24, spotlight: 28, full: 999 } as const;

/** Font family names as registered in the root layout (expo-google-fonts). */
export const fonts = {
  regular: "BeVietnamPro_400Regular",
  medium: "BeVietnamPro_500Medium",
  semibold: "BeVietnamPro_600SemiBold",
  bold: "BeVietnamPro_700Bold",
  extrabold: "BeVietnamPro_800ExtraBold",
  /** Fraunces: onboarding and sign-in only, as on the web landing and auth dialog. */
  display: "Fraunces_800ExtraBold",
  /** Patrick Hand: hand-written notes on onboarding, auth, empty and success states only. */
  hand: "PatrickHand_400Regular",
} as const;

export type FontWeight = keyof Omit<typeof fonts, "display" | "hand">;

/** Marker yellow behind a highlighted word in decorated titles (same in both themes: it sits on ink text). */
export const highlighter = "#f9dc7a";

/** shadow-card from the web, expressed for React Native. */
export const shadowCard = {
  shadowColor: "#1f1b14",
  shadowOpacity: 0.07,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 6 },
  elevation: 2,
} as const;

export const shadowPop = {
  shadowColor: "#1f1b14",
  shadowOpacity: 0.16,
  shadowRadius: 28,
  shadowOffset: { width: 0, height: 12 },
  elevation: 8,
} as const;

/** "#rrggbb" → "r g b", the channel format Tailwind's `<alpha-value>` expects. */
export function channels(hex: string): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}
