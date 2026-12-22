import fontaine from 'fontaine/postcss';

const localFallbacks = {
  'Handjet Variable': ['Roboto Condensed', 'Arial', 'Liberation Sans', 'Noto Sans'],
  'Hanken Grotesk Variable': ['Helvetica Neue', 'Segoe UI', 'Roboto', 'Arial', 'Liberation Sans', 'Noto Sans'],
  'JetBrains Mono Variable': ['Roboto Mono', 'Courier New', 'Liberation Mono', 'Noto Sans Mono'],
};

export default {
  plugins: [
    fontaine({
      // The browser tries the last matching local face first.
      fallbacks: Object.fromEntries(
        Object.entries(localFallbacks).map(([family, fonts]) => [family, fonts.toReversed()]),
      ),
      resolvePath(url) {
        // Use one full Latin sample for each family and style. Other Fontsource
        // subsets are still served, but should not generate competing fallbacks.
        const font = url.match(/^\.\.\/fonts\/([\w-]+\/files\/[\w-]+-latin-wght-(?:normal|italic)\.woff2)$/);

        if (font) {
          return new URL(`./node_modules/@fontsource-variable/${font[1]}`, import.meta.url);
        }
      },
    }),
  ],
  map: false,
};
