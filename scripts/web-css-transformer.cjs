/**
 * `expo start --no-dev` leaves web stylesheets out of the bundle, as an export does, but the
 * dev server's HTML never links them, so the page renders unstyled. Ask Expo's transformer for
 * its development output on those files only, which puts the CSS in a <style> tag at runtime.
 */
module.exports.transform = (config, projectRoot, filename, data, options) => {
  const { transform } = require(config.webCss_transformerPath);
  const inline = options.platform === "web" && !options.dev && /\.(s?css|sass)$/.test(filename);
  return transform(config, projectRoot, filename, data, inline ? { ...options, dev: true } : options);
};
