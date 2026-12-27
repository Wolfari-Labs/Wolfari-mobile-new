import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

test("map keeps the road across pin updates, clears it on null and redraws on reload", () => {
  const template = readFileSync(new URL("../scripts/trip-map.html", import.meta.url), "utf8");
  const script = template.split("<script>").at(-1).split("</script>")[0];
  const lines = [];
  const listeners = {};
  class MapView {
    touchZoomRotate = { disableRotation() {} };
    on(event, handler) { listeners[event] = handler; }
    getStyle() { return { layers: [] }; }
    getSource() { return { setData: ({ geometry }) => lines.push(geometry.coordinates.length) }; }
    addSource() {}
    addLayer() {}
    addControl() {}
    getLayer() {}
    setPaintProperty() {}
    setLayoutProperty() {}
  }
  const window = { ReactNativeWebView: { postMessage() {} } };
  runInNewContext(script, {
    window, setTimeout() {},
    maplibregl: { Map: MapView, LngLatBounds: class { extend() {} }, AttributionControl: class {} },
  });
  const state = () => ({ pins: [], look: "standard" });
  window.setTripMap(state(), { line: [[108, 16], [109, 17]] });
  listeners["style.load"]();
  window.setTripMap(state());
  window.setTripMap({ ...state(), look: "paper" });
  assert.deepEqual(lines, [2]);
  listeners["style.load"]();
  window.setTripMap(state(), null);
  window.setTripMap(state());
  assert.deepEqual(lines, [2, 2, 0]);
});
