import { usePathname } from "expo-router";
import { createContext, useContext, useEffect, useRef, useState, type PropsWithChildren } from "react";
import { BackHandler, Keyboard, StyleSheet, View } from "react-native";
import { Easing, ReduceMotion, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { useAccessibilityPreferences } from "@/shared/hooks/use-accessibility-preferences";
import { ARRIVAL_MS } from "@/shared/ui/arrival-motion";
import { CLOUDS, PLUS, type Point } from "./model/page-flight";
import { CloudOverlay, PlusOverlay, type CardStart } from "./page-overlays";

type Flight =
  | { kind: "plus"; opening: boolean; /** The old page is leaving: no touches, no native transition. */ blocking: boolean; from: Point }
  | { kind: "clouds"; opening: boolean; blocking: boolean; card?: CardStart };

type Opener = {
  flight: Flight | undefined;
  /** 0 to 1 while the blocks of the "new trip" page rise into place, 1 at rest. */
  rise: SharedValue<number>;
  openFromPlus: (from: Point, go: () => void) => void;
  openFromCard: (card: CardStart, go: () => void) => void;
  /** The same way back. `go` leaves the page. */
  close: (kind: Flight["kind"], go: () => void) => void;
};

const OpenerContext = createContext<Opener | null>(null);

export function usePageOpener() {
  const opener = useContext(OpenerContext);
  if (!opener) throw new Error("usePageOpener must be used inside PageOpenerProvider");
  return opener;
}

/** True, for the whole life of the page that calls it, when that flight brought the person here. */
export function useOpenedBy(kind: Flight["kind"]) {
  const { flight } = usePageOpener();
  return useState(() => flight?.kind === kind && flight.opening && flight.blocking)[0];
}

/** Longest wait for a new page, so a slow or redirected route never leaves the cover up. */
const LANDING_MS = 900;
const HANDOVER_MS = 140;
/** Centre of the close button in the header of a `Screen`: gutter 20, top padding 12, row 48. */
const CLOSE = { x: 42, y: 36 };

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const frames = () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

function run(value: SharedValue<number>, to: number, duration: number) {
  return new Promise<void>((resolve) => {
    const done = () => resolve();
    value.set(
      withTiming(to, { duration, easing: Easing.linear, reduceMotion: ReduceMotion.Never }, () => {
        "worklet";
        scheduleOnRN(done);
      }),
    );
  });
}

/**
 * Plays the two page openings above the navigator. The overlay covers the old page, the route
 * changes unseen underneath, then the overlay uncovers the new page.
 */
export function PageOpenerProvider({ children }: PropsWithChildren) {
  const { reduceMotion } = useAccessibilityPreferences();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const [flight, setFlight] = useState<Flight>();
  const clock = useSharedValue(0);
  const veil = useSharedValue(1);
  const rise = useSharedValue(1);
  const turn = useRef(0);
  const blocking = useRef(false);
  const landing = useRef<(() => void) | undefined>(undefined);
  const plusAt = useRef<Point>({ x: 0, y: 0 });

  useEffect(() => {
    landing.current?.();
  }, [pathname]);

  const held = !!flight?.blocking;
  useEffect(() => {
    if (!held) return;
    // Android back would leave the page that is already on its way out.
    const back = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => back.remove();
  }, [held]);

  /** Changes the route and resolves once the page it leads to has been drawn. */
  async function travel(go: () => void) {
    const landed = new Promise<void>((resolve) => {
      landing.current = resolve;
    });
    go();
    await Promise.race([landed, pause(LANDING_MS)]);
    landing.current = undefined;
    await frames();
  }

  async function play(next: Flight, go: () => void) {
    if (blocking.current) return;
    if (reduceMotion) return go();
    const current = ++turn.current;
    const replaced = () => turn.current !== current;
    blocking.current = true;
    Keyboard.dismiss();
    if (next.opening) {
      clock.set(0);
      veil.set(1);
    } else if (next.kind === "plus") {
      clock.set(PLUS.hold);
      veil.set(0);
    } else if (!flight) clock.set(1);
    setFlight(next);
    // Let the overlay mount, so its first frames are not lost.
    await frames();

    const release = () => {
      blocking.current = false;
      setFlight({ ...next, blocking: false });
    };
    if (next.kind === "plus" && next.opening) {
      rise.set(0);
      const covered = run(clock, PLUS.hold, PLUS.ms * PLUS.hold);
      await pause(PLUS.ms * PLUS.go);
      await Promise.all([covered, travel(go)]);
      release();
      void run(rise, 1, ARRIVAL_MS);
      await run(veil, 0, HANDOVER_MS);
    } else if (next.kind === "plus") {
      await run(veil, 1, HANDOVER_MS);
      await travel(go);
      release();
      await run(clock, 0, PLUS.ms * PLUS.hold * 0.72);
    } else if (next.opening) {
      const covered = run(clock, CLOUDS.hold, CLOUDS.ms * CLOUDS.hold);
      await pause(CLOUDS.ms * CLOUDS.go);
      await Promise.all([covered, travel(go)]);
      release();
      await run(clock, 1, CLOUDS.ms * (1 - CLOUDS.hold));
    } else {
      await run(clock, CLOUDS.backHold, CLOUDS.ms * (1 - CLOUDS.backHold) * 0.72);
      await travel(go);
      release();
      await run(clock, 0, CLOUDS.ms * CLOUDS.backHold * 0.72);
    }
    if (!replaced()) setFlight(undefined);
  }

  const opener: Opener = {
    flight,
    rise,
    openFromPlus: (from, go) => {
      plusAt.current = from;
      void play({ kind: "plus", opening: true, blocking: true, from }, go);
    },
    openFromCard: (card, go) => void play({ kind: "clouds", opening: true, blocking: true, card }, go),
    close: (kind, go) =>
      void play(kind === "plus" ? { kind, opening: false, blocking: true, from: plusAt.current } : { kind, opening: false, blocking: true }, go),
  };

  return (
    <OpenerContext.Provider value={opener}>
      {children}
      {flight && (
        <View
          pointerEvents={flight.blocking ? "auto" : "none"}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          aria-hidden
          style={[StyleSheet.absoluteFill, { zIndex: 900, overflow: "hidden" }]}
        >
          {flight.kind === "plus" ? (
            <PlusOverlay clock={clock} veil={veil} from={flight.from} to={{ x: CLOSE.x, y: insets.top + CLOSE.y }} />
          ) : (
            <CloudOverlay clock={clock} card={flight.card} />
          )}
        </View>
      )}
    </OpenerContext.Provider>
  );
}
