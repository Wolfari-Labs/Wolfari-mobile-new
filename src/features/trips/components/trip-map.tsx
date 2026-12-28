import { Asset } from "expo-asset";
import { File } from "expo-file-system";
import { openURL } from "expo-linking";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView, type WebViewProps } from "react-native-webview";

import { release } from "../../../map-vn/basemap.mjs";
import { MAP_TONES, ROUTE_COLORS, type TripMapProps } from "./trip-map.types";

export type { MapPoint, MapRoute } from "./trip-map.types";

// MapLibre runs without a Google Maps key on both native platforms.
export const mapAvailable = true;

/** The bundled map uses the Wolfari origin for its network requests. */
const PAGE_URL = "https://wolfari.thepiece.io.vn/";

let page: Promise<string> | undefined;
/** `scripts/build-trip-map.mjs` makes the file; it is read once for the life of the app. */
function loadPage() {
  page ??= (async () => {
    const [asset] = await Asset.loadAsync(require("../../../../assets/map/trip-map.html"));
    if (!asset.localUri) throw Error("Map page unavailable");
    const html = await new File(asset.localUri).text();
    if (!html.includes(`"wolfari:release":"${release}"`)) throw Error("Outdated map page");
    return html;
  })().catch((error) => {
    page = undefined;
    throw error;
  });
  return page;
}

/** MapLibre in a WebView, with the website's basemap: it needs no key. The browser build has its own. */
export function TripMap({ points, selectedId, onSelect, route, mapType = "standard", onUserMove, fitKey, height = 300 }: TripMapProps) {
  const insets = useSafeAreaInsets();
  const view = useRef<WebView<WebViewProps>>(null);
  const [html, setHtml] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    loadPage().then(
      (source) => active && setHtml(source),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  // Keep potentially thousands of road coordinates off the bridge on pin taps.
  const lastRoute = useRef<string | undefined>(undefined);
  const routeJson = useMemo(() => JSON.stringify(
    route && route.geometry.length > 1
      ? {
          line: route.geometry.map((point) => [point.longitude, point.latitude]),
          dashed: route.estimated,
          colour: route.estimated ? ROUTE_COLORS.estimated : ROUTE_COLORS.road,
        }
      : null,
  ), [route]);
  const state = JSON.stringify({
    pins: points.map((point) => {
      const tone = MAP_TONES[point.tone === "stop" && point.label === "1" ? "start" : (point.tone ?? "saved")];
      return {
        id: point.id,
        at: [point.longitude, point.latitude],
        name: point.name,
        label: point.label ?? "•",
        fill: tone.fill,
        text: tone.text,
        selected: point.id === selectedId,
        above: point.tone === "stop",
      };
    }),
    look: mapType,
    fitKey,
    // Clear of the search bar and chips above, and of the buttons below.
    padding: { top: insets.top + 128, bottom: 84, left: 34, right: 34 },
  });
  useEffect(() => {
    if (!open || !view.current) return;
    const change = lastRoute.current === routeJson ? "" : `,${routeJson}`;
    view.current.injectJavaScript(`window.setTripMap(${state}${change}); true;`);
    lastRoute.current = routeJson;
  }, [open, state, routeJson]);

  const restart = () => {
    lastRoute.current = undefined;
    setOpen(false);
    setFailed(false);
    setAttempt((value) => value + 1);
  };

  return (
    <View style={[styles.container, { height }]} accessibilityLabel="Bản đồ các địa điểm của hành trình">
      {!!html && !failed && (
        <WebView<WebViewProps>
          key={attempt}
          ref={view}
          source={{ html, baseUrl: PAGE_URL }}
          style={styles.page}
          // Android: a finger on the map moves the map, not the page around it.
          nestedScrollEnabled
          scrollEnabled={false}
          overScrollMode="never"
          textZoom={100}
          setSupportMultipleWindows={false}
          onShouldStartLoadWithRequest={({ url }) => {
            if (url === PAGE_URL || url === "about:blank") return true;
            // The map's credits open in the browser.
            if (url.startsWith("https://")) void openURL(url).catch(() => {});
            return false;
          }}
          onError={() => setFailed(true)}
          // The system may drop a page in the background: start it again.
          onRenderProcessGone={restart}
          onContentProcessDidTerminate={restart}
          onMessage={({ nativeEvent }) => {
            const message = JSON.parse(nativeEvent.data);
            if (message.type === "open") setOpen(true);
            else if (message.type === "ready") setFailed(false);
            else if (message.type === "failed") setFailed(true);
            else if (message.type === "select") onSelect(message.id);
            else if (message.type === "move") onUserMove?.(message.region);
          }}
        />
      )}
      {failed && (
        <Pressable accessibilityRole="button" onPress={restart} style={styles.notice}>
          <Text style={styles.noticeText}>Chưa tải được bản đồ. Chạm để thử lại</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { overflow: "hidden", backgroundColor: "#e1f2ec" },
  page: { flex: 1, backgroundColor: "#e1f2ec" },
  notice: { position: "absolute", top: "55%", alignSelf: "center", borderRadius: 22, backgroundColor: "#FFFFFF", paddingHorizontal: 18, paddingVertical: 12 },
  noticeText: { color: "#0f3a45", fontSize: 14, fontWeight: "700" },
});
