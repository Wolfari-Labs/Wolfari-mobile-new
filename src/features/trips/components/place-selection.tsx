import { createContext, useContext, useMemo, useState, type PropsWithChildren } from "react";
import { useSharedValue, type SharedValue } from "react-native-reanimated";

import type { Box } from "@/features/shell/model/page-flight";
import type { PlaceItem } from "../model/place-item";

/** The photo on its way between a row of the list and the place page. */
export type PhotoFlight = { row: string; from: Box };

type SelectionState = {
  place?: PlaceItem;
  selectPlace: (place: PlaceItem) => void;
  /** How the place page is to be opened: from the photo of that row, or plainly. */
  flight?: PhotoFlight;
  setFlight: (flight: PhotoFlight | undefined) => void;
  /** The row whose photo is on the place page now, "" when all are at home. */
  away: SharedValue<string>;
  /** 0 in the list, 1 on the page, and how far a finger has pulled the page down. */
  open: SharedValue<number>;
  pull: SharedValue<number>;
};

// Keep the licensed image and save token in this trip's navigation stack.
const Selection = createContext<SelectionState | null>(null);
export function PlaceSelectionProvider({ children }: PropsWithChildren) {
  const [place, selectPlace] = useState<PlaceItem>();
  const [flight, setFlight] = useState<PhotoFlight>();
  const away = useSharedValue("");
  const open = useSharedValue(0);
  const pull = useSharedValue(0);
  const value = useMemo(() => ({ place, selectPlace, flight, setFlight, away, open, pull }), [away, flight, open, place, pull]);
  return <Selection.Provider value={value}>{children}</Selection.Provider>;
}
export function usePlaceSelection() {
  const value = useContext(Selection);
  if (!value) throw Error("PlaceSelectionProvider is required.");
  return value;
}
