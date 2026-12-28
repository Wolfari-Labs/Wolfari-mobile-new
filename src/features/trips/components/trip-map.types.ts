import type { LatLng, MapRegion } from "../model/place";

/** saved: the group's place · result: a search result · stop: a numbered stop on a day route. */
export type MapPoint = LatLng & { id: string; name: string; tone?: "saved" | "result" | "stop"; label?: string };
export type MapRoute = { geometry: LatLng[]; estimated: boolean };
export type TripMapProps = {
  points: MapPoint[];
  selectedId?: string;
  onSelect: (id: string) => void;
  route?: MapRoute;
  mapType?: "standard" | "paper";
  /** Called after the user pans or zooms (not after the map fits itself). */
  onUserMove?: (region: MapRegion) => void;
  /** The browser could not open the controlled basemap. Keep the list available. */
  onTilesUnavailable?: () => void;
  /** Change it to make the map frame the current points again. */
  fitKey?: string;
  height?: number;
};

export const MAP_TONES = {
  saved: { fill: "#0c7560", text: "#FFFFFF" },
  result: { fill: "#FFFFFF", text: "#0f3a45" },
  start: { fill: "#c2680f", text: "#FFFFFF" },
  stop: { fill: "#0c7560", text: "#FFFFFF" },
} as const;

/** Route line: teal on the road, a lighter dashed teal when only estimated. */
export const ROUTE_COLORS = { road: "#0c7560", estimated: "#3aa58f" } as const;
