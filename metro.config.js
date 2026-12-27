const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const config = getDefaultConfig(__dirname);

// Only the dev server needs this: `expo export` extracts the CSS and links it from the HTML.
if (process.argv[2] === "start") {
  config.transformer.webCss_transformerPath = config.transformerPath;
  config.transformerPath = require.resolve("./scripts/web-css-transformer.cjs");
}

module.exports = withNativeWind(config, {
  input: "./global.css",
  inlineRem: 16,
});
