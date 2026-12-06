// Colours resolve through CSS variables set by ThemeProvider (src/shared/theme/theme-provider.tsx),
// so light and dark share one set of class names — the same names web-new uses.
const color = (name) => `rgb(var(--${name}) / <alpha-value>)`;
const names = [
  "background", "surface", "surface-muted", "surface-sunken", "foreground", "muted-foreground",
  "border", "input", "ink", "primary", "primary-hover", "primary-foreground", "primary-soft",
  "primary-soft-foreground", "accent", "accent-soft", "accent-soft-foreground", "sun", "sun-soft",
  "sun-soft-foreground", "success", "success-soft", "warning", "warning-soft", "danger", "danger-soft",
  "info", "info-soft",
];

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: Object.fromEntries(names.map((n) => [n, color(n)])),
      borderRadius: { sm: "8px", md: "12px", lg: "16px", card: "22px", xl: "24px", spotlight: "28px" },
      fontFamily: {
        sans: ["BeVietnamPro_400Regular"],
        "sans-medium": ["BeVietnamPro_500Medium"],
        "sans-semibold": ["BeVietnamPro_600SemiBold"],
        "sans-bold": ["BeVietnamPro_700Bold"],
        "sans-extrabold": ["BeVietnamPro_800ExtraBold"],
        display: ["Fraunces_800ExtraBold"],
        hand: ["PatrickHand_400Regular"],
      },
    },
  },
  plugins: [],
};
