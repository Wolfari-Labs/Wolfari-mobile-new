import { useEffect } from "react";
import { Platform } from "react-native";
import { Gesture } from "react-native-gesture-handler";
import {
  Easing,
  ReduceMotion,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN, scheduleOnUI } from "react-native-worklets";

import { CARRY_Y, flightMs, flightPose, LAND_Y, nearestTab, tabCentre, type Flight } from "./model/tab-flight";

const HOLD_MS = 220;
/** The plane has touched down for the eye slightly before its curve ends. */
const LANDED = 0.98;

/**
 * Motion of the tab bar, all on the UI thread. The tab itself changes at once; the plane only
 * follows. Holding the bar, or sliding along it, carries the plane to another tab.
 */
export function useTabFlight({ index, count, reduceMotion, onSelect }: { index: number; count: number; reduceMotion: boolean; onSelect: (index: number) => void }) {
  const width = useSharedValue(0);
  const target = useSharedValue(index);
  const progress = useSharedValue(1);
  const carrying = useSharedValue(false);
  /** Which of the two racing gestures holds the plane; the losing one also finalizes. */
  const holder = useSharedValue("");
  const releasedAt = useSharedValue(0);
  const carryX = useSharedValue(0);
  const flip = useSharedValue(1);
  const flight = useSharedValue<Flight>({ fromX: 0, fromY: LAND_Y, toX: 0, toY: LAND_Y, flip: 1 });

  const pose = useDerivedValue(() => {
    if (carrying.get()) return { x: carryX.get(), y: CARRY_Y, angle: flip.get() < 0 ? 188 : -8, trail: "M0 0", flip: flip.get(), air: true };
    const t = progress.get();
    return { ...flightPose(flight.get(), t), flip: flight.get().flip, air: t < LANDED };
  });
  /** The tab drawn as selected: none in mid-flight, the nearest one while carrying. */
  const open = useDerivedValue(() => {
    if (carrying.get()) return nearestTab(carryX.get(), width.get(), count);
    return progress.get() < LANDED ? -1 : target.get();
  });

  const fly = (to: number) => {
    "worklet";
    if (!carrying.get() && target.get() === to) return;
    const flying = carrying.get() || progress.get() < LANDED;
    const fromX = flying ? pose.get().x : tabCentre(target.get(), width.get(), count);
    const fromY = flying ? pose.get().y : LAND_Y;
    const toX = tabCentre(to, width.get(), count);
    const direction = Math.abs(toX - fromX) < 24 ? flip.get() : toX < fromX ? -1 : 1;
    const next = { fromX, fromY, toX, toY: LAND_Y, flip: direction };
    flight.set(next);
    flip.set(direction);
    target.set(to);
    carrying.set(false);
    if (reduceMotion || !width.get()) {
      progress.set(1);
      return;
    }
    progress.set(0);
    progress.set(withTiming(1, { duration: flightMs(next), easing: Easing.inOut(Easing.quad), reduceMotion: ReduceMotion.Never }));
  };

  // Also covers tabs opened from inside a screen, the back button and links.
  useEffect(() => {
    scheduleOnUI(fly, index);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new tab starts a flight
  }, [index]);

  const carry = (name: string, gesture: ReturnType<typeof Gesture.Pan>) =>
    gesture
      .maxPointers(1)
      .shouldCancelWhenOutside(false)
      .onStart((event) => {
        "worklet";
        carryX.set(Math.max(tabCentre(0, width.get(), count), Math.min(tabCentre(count - 1, width.get(), count), event.x)));
        holder.set(name);
        carrying.set(true);
      })
      .onUpdate((event) => {
        "worklet";
        const x = Math.max(tabCentre(0, width.get(), count), Math.min(tabCentre(count - 1, width.get(), count), event.x));
        if (Math.abs(x - carryX.get()) > 0.5) flip.set(x < carryX.get() ? -1 : 1);
        carryX.set(x);
      })
      .onFinalize((_event, success) => {
        "worklet";
        if (!carrying.get() || holder.get() !== name) return;
        releasedAt.set(performance.now());
        const to = success ? nearestTab(carryX.get(), width.get(), count) : index;
        fly(to);
        if (to !== index) scheduleOnRN(onSelect, to);
      });
  const gesture = Gesture.Race(carry("slide", Gesture.Pan().activeOffsetX([-8, 8])), carry("hold", Gesture.Pan().activateAfterLongPress(HOLD_MS)));

  return {
    pose,
    open,
    gesture,
    /** Call before navigating, so the plane leaves without waiting for the next screen to render. */
    flyTo: (to: number) => scheduleOnUI(fly, to),
    /**
     * Browsers still click the tab where a drag began; that click is not a choice. Compares when
     * the click was made, as it can be handled long after if the new screen is slow to render.
     */
    isDragClick: (clickedAt: number) => Platform.OS === "web" && releasedAt.get() > 0 && clickedAt - releasedAt.get() < 80,
    onWidth: (value: number) => width.set(value),
  };
}
