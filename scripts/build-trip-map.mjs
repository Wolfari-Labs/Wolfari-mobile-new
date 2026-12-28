import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { vietnamStyle, watchBasemap } from '../src/map-vn/basemap.mjs';

// The app's map page as one Metro asset. MapLibre ships with the app; only the map tiles come from the network.
const require = createRequire(import.meta.url);
const [template, code, css, data] = await Promise.all([
  readFile(new URL('./trip-map.html', import.meta.url), 'utf8'),
  readFile(require.resolve('maplibre-gl/dist/maplibre-gl.js'), 'utf8'),
  readFile(require.resolve('maplibre-gl/dist/maplibre-gl.css'), 'utf8'),
  readFile(new URL('../src/map-vn/vietnam.json', import.meta.url), 'utf8'),
]);
const dir = new URL('../assets/map/', import.meta.url);
await mkdir(dir, { recursive: true });
await writeFile(new URL('trip-map.html', dir), template
  .replace('/* MAP_STYLE */ null', () => JSON.stringify(vietnamStyle(JSON.parse(data))).replaceAll('<', '\\u003c'))
  .replace('/* MAP_WATCH */ null', () => watchBasemap.toString())
  .replace('/* MAP_CSS */', () => css)
  .replace('/* MAP_JS */', () => code.replace(/\/\/# sourceMappingURL.*/, '').replaceAll('</script', '<\\/script')));
