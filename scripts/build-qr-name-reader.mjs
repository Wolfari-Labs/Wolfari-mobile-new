import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { gunzipSync } from 'node:zlib';

// One Metro asset, loaded only for a photo whose VietQR has no name. Both the
// engine and the Vietnamese model ship with the app; the reader needs no CDN.
// The SIMD engine reads about four times faster. A WebView too old for it (before Chrome 91,
// Safari 16.4) finds no name, and the person types it.
const require = createRequire(import.meta.url);
const [template, core, model] = await Promise.all([
  readFile(new URL('./qr-name-reader.html', import.meta.url), 'utf8'),
  readFile(require.resolve('tesseract.js-core/tesseract-core-simd-lstm.wasm.js'), 'utf8'),
  readFile(require.resolve('@tesseract.js-data/vie/4.0.0_best_int/vie.traineddata.gz')),
]);
const dir = new URL('../assets/ocr/', import.meta.url);
await mkdir(dir, { recursive: true });
await writeFile(new URL('reader.html', dir), template
  .replace('/* OCR_CORE */', () => core)
  .replace('/* OCR_MODEL */', () => gunzipSync(model).toString('base64')));
