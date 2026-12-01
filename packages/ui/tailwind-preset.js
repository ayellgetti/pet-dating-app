const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

/** Colour names map to the CSS variables in src/tokens.css. */
export default {
  theme: {
    extend: {
      colors: Object.fromEntries(
        [
          'primary', 'primary-strong', 'primary-soft', 'secondary', 'accent', 'background', 'surface', 'text', 'muted', 'border', 'line',
          'success', 'danger',
        ].map((name) => [name, token(name)]),
      ),
      fontFamily: { sans: ['var(--font)'] },
      boxShadow: {
        soft: '0 8px 24px rgb(30 30 42 / 0.08)',
        lift: '0 6px 16px rgb(216 27 96 / 0.35)',
      },
    },
  },
};
