const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

/** Colour names map to the CSS variables in src/tokens.css. */
export default {
  theme: {
    extend: {
      colors: Object.fromEntries(
        ['primary', 'primary-strong', 'secondary', 'accent', 'background', 'surface', 'text', 'muted', 'border', 'success', 'danger'].map(
          (name) => [name, token(name)],
        ),
      ),
    },
  },
};
