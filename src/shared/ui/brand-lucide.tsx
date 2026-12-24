import * as Lucide from "lucide-react-native";
import type { LucideIcon, LucideProps } from "lucide-react-native";
import { forwardRef, type ComponentType } from "react";
import { SvgXml } from "react-native-svg";

import { useTheme } from "@/shared/theme/theme-provider";
import { BRAND_ICONS, type BrandIconName } from "./brand-icons";

const WHITE = new Set(["#fff", "#ffffff", "white"]);

/**
 * Drop-in replacements for the lucide icons that have a Wolfari brand counterpart: same names and
 * props, so a screen only changes where it imports them from. They draw the full-colour brand icon,
 * except when tinted for a solid fill (white or the primary foreground, as on primary buttons): then
 * the original stroke icon keeps the requested colour so it stays readable.
 */
// `Fallback` must be capitalised at the parameter: React Compiler inlines a local alias, which turns the JSX into an unknown `<fallback>` tag.
function brand(name: BrandIconName, Fallback: ComponentType<LucideProps>): LucideIcon {
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" stroke-linecap="round" stroke-linejoin="round">${BRAND_ICONS[name]}</svg>`;
  const Icon = forwardRef<unknown, LucideProps>(function BrandLucideIcon(props, _ref) {
    const { colors } = useTheme();
    const color = typeof props.color === "string" ? props.color.toLowerCase() : undefined;
    if (color && (WHITE.has(color) || color === colors.primaryForeground.toLowerCase())) return <Fallback {...props} />;
    const size = Number(props.size ?? 24);
    return <SvgXml xml={xml} width={size} height={size} style={props.style} />;
  });
  Icon.displayName = `Brand(${name})`;
  return Icon as unknown as LucideIcon;
}

export const BadgeCheck = brand("success", Lucide.BadgeCheck);
export const Backpack = brand("packing", Lucide.Backpack);
export const BedDouble = brand("hotel", Lucide.BedDouble);
export const Bell = brand("bell", Lucide.Bell);
export const BellRing = brand("bell", Lucide.BellRing);
export const Briefcase = brand("trips", Lucide.Briefcase);
export const CalendarClock = brand("plan", Lucide.CalendarClock);
export const CalendarDays = brand("plan", Lucide.CalendarDays);
export const CalendarPlus = brand("plan", Lucide.CalendarPlus);
export const CalendarRange = brand("plan", Lucide.CalendarRange);
export const Camera = brand("camera", Lucide.Camera);
export const Car = brand("car", Lucide.Car);
export const CarFront = brand("car", Lucide.CarFront);
export const CircleAlert = brand("warning", Lucide.CircleAlert);
export const CircleCheck = brand("success", Lucide.CircleCheck);
export const CircleX = brand("error", Lucide.CircleX);
export const Clock = brand("clock", Lucide.Clock);
export const Clock3 = brand("clock", Lucide.Clock3);
export const Cloud = brand("weather", Lucide.Cloud);
export const CloudOff = brand("offline", Lucide.CloudOff);
export const CloudRain = brand("weather", Lucide.CloudRain);
export const Coffee = brand("food", Lucide.Coffee);
export const Compass = brand("compass", Lucide.Compass);
export const Eye = brand("eye", Lucide.Eye);
export const HandCoins = brand("fund", Lucide.HandCoins);
export const Heart = brand("heart", Lucide.Heart);
export const House = brand("home", Lucide.House);
export const ImagePlus = brand("photo", Lucide.ImagePlus);
export const ImageUp = brand("photo", Lucide.ImageUp);
export const Info = brand("info", Lucide.Info);
export const Link2 = brand("link", Lucide.Link2);
export const Lock = brand("closure", Lucide.Lock);
export const LogOut = brand("logout", Lucide.LogOut);
export const Mail = brand("invitation", Lucide.Mail);
export const Map = brand("map", Lucide.Map);
export const MapPin = brand("pin", Lucide.MapPin);
export const Moon = brand("moon", Lucide.Moon);
export const Pencil = brand("edit", Lucide.Pencil);
export const PiggyBank = brand("fund", Lucide.PiggyBank);
export const QrCode = brand("qr", Lucide.QrCode);
export const Receipt = brand("receipt", Lucide.Receipt);
export const RefreshCw = brand("sync", Lucide.RefreshCw);
export const Route = brand("map", Lucide.Route);
export const Search = brand("search", Lucide.Search);
export const Settings2 = brand("settings", Lucide.Settings2);
export const Share2 = brand("share", Lucide.Share2);
export const Shirt = brand("shirt", Lucide.Shirt);
export const SlidersHorizontal = brand("filter", Lucide.SlidersHorizontal);
export const Ticket = brand("ticket", Lucide.Ticket);
export const Trash2 = brand("trash", Lucide.Trash2);
export const UserRound = brand("user", Lucide.UserRound);
export const Users = brand("crew", Lucide.Users);
export const Utensils = brand("food", Lucide.Utensils);
export const Wallet = brand("fund", Lucide.Wallet);
/** Not a lucide name: the suitcase, for the trips tab. */
export const Trips = brand("trips", Lucide.Briefcase);
