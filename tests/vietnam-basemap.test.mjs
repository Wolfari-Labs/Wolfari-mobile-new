import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createRequire } from "node:module";
import { vietnamStyle, watchBasemap } from "../src/map-vn/basemap.mjs";

// Exercise the expression evaluator shipped with this app's MapLibre.
const require = createRequire(import.meta.url);
const { featureFilter, validateStyleMin } = createRequire(require.resolve("maplibre-gl"))("@maplibre/maplibre-gl-style-spec");
const data = require("../src/map-vn/vietnam.json");
const style = vietnamStyle(data);
const html = readFileSync(new URL("../assets/map/trip-map.html", import.meta.url), "utf8");

test("native HTML and both browser clients share the same validated release", () => {
  assert.deepEqual(validateStyleMin(style), []);
  assert.equal(createHash("sha256").update(JSON.stringify(style)).digest("hex"),
    "78a2fa921a97d909b4fc88e671969fa50c51f55c5646cb91128043d7cde82711");
  assert.ok(html.includes(JSON.stringify(style).replaceAll("<", "\\u003c")));
  assert.ok(html.includes(watchBasemap.toString()));
  assert.doesNotMatch(html, /tile\.openstreetmap\.org|tiles\.openfreemap\.org\/styles\//);
  const features = style.sources["vn-islands"].data.features;
  assert.deepEqual(features.filter(f => ["group", "sea"].includes(f.properties.kind)).map(f => f.properties.name),
    ["Quần đảo Hoàng Sa\n(Việt Nam)", "Quần đảo Trường Sa\n(Việt Nam)", "Biển Đông"]);
  assert.equal(features.filter(f => f.properties.kind === "island").length, 38);
  assert.ok(features.every(f => f.geometry.type === "Point"));
  assert.throws(() => vietnamStyle({ ...data, version: "old" }));
  assert.throws(() => vietnamStyle({ ...data, places: data.places.slice(1) }));
});

// World tile, 8192 units, Web Mercator. Using a real filter catches mistakes in line
// intersection and source-layer selection that a simple string check cannot detect.
function visible(id, properties, coordinates) {
  const { filter } = featureFilter(style.layers.find(l => l.id === id).filter);
  const line = coordinates.map(([lon, lat]) => ({
    x: 8192 * (lon + 180) / 360,
    y: 4096 * (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI),
  }));
  return filter({ zoom: 8 }, { type: line.length === 1 ? 1 : 2, properties, geometry: [line] }, { z: 0, x: 0, y: 0 });
}

test("suppress even renamed or untranslated offshore features without replacing unrelated names", () => {
  for (const [, name, , lon, lat] of data.places)
    assert.equal(visible("label_city", { class: "city", name }, [[lon, lat]]), false, name);
  assert.equal(visible("label_city", { class: "city", "name:vi": "Tam Sa" }, [[112.34, 16.83]]), false);
  assert.equal(visible("label_city", { class: "city", name: "Trường Sa" }, [[112.94, 28.23]]), true);
  assert.equal(visible("water_name_point_label", { class: "sea", name: "South China Sea" }, [[115, 14]]), false);
  assert.equal(visible("water_name_point_label", { class: "sea", name: "Sulu Sea" }, [[120, 9]]), true);
  assert.equal(visible("water_name_line_label", { class: "sea" }, [[103, 13], [122, 13]]), false);
  assert.equal(visible("boundary_2", { admin_level: 2 }, [[109, 16], [118, 16]]), false);
  assert.equal(visible("boundary_2", { admin_level: 2 }, [[105, 20], [106, 20]]), true);
});

test("a late font error fails closed once, ordinary route activity cannot declare readiness", () => {
  const handlers = new Map();
  const events = [];
  const stop = watchBasemap({
    on: (name, handler) => handlers.set(name, handler),
    off: name => handlers.delete(name),
  }, () => events.push("ready"), () => events.push("failed"));
  handlers.get("sourcedata")({ sourceId: "route", tile: { state: "loaded" } });
  handlers.get("sourcedata")({ sourceId: "vn-islands", tile: { state: "loaded" } });
  assert.deepEqual(events, []);
  handlers.get("load")();
  const error = handlers.get("error");
  error({ error: new Error("glyph unavailable") });
  error({ error: new Error("font unavailable") });
  assert.deepEqual(events, ["ready", "failed"]);
  assert.equal(handlers.size, 0);
  stop();
});
