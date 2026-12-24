import { View } from "react-native";
import { SvgXml } from "react-native-svg";

import { BRAND_ICONS, type BrandIconName } from "./brand-icons";

export type { BrandIconName };

const xml = (name: BrandIconName) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" stroke-linecap="round" stroke-linejoin="round">${BRAND_ICONS[name]}</svg>`;

/** Full-colour icon from the Wolfari set (same set as web-new). Decorative unless labelled. */
export function BrandIcon({ name, size = 24, label }: { name: BrandIconName; size?: number; label?: string }) {
  return (
    <View
      accessible={!!label}
      accessibilityRole={label ? "image" : undefined}
      accessibilityLabel={label}
      importantForAccessibility={label ? "yes" : "no-hide-descendants"}
      accessibilityElementsHidden={!label}
    >
      <SvgXml xml={xml(name)} width={size} height={size} />
    </View>
  );
}
