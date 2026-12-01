// WCAG contrast of text colours, to keep the HUD readable on a phone as well as on a big screen.

const channel = (c) => {
  const s = c / 255;

  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Relative luminance of "#rrggbb" (0 to 1). */
export const luminance = (hex) => {
  const [r, g, b] = rgb(hex).map(channel);

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** WCAG contrast ratio of two "#rrggbb" colours (1 to 21). */
export const contrastRatio = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);

  return (hi + 0.05) / (lo + 0.05);
};

/** The colour of `top` painted at `alpha` over `bottom`. */
export const over = (top, bottom, alpha) => {
  const t = rgb(top);
  const b = rgb(bottom);

  return `#${t.map((v, i) => Math.round(v * alpha + b[i] * (1 - alpha)).toString(16).padStart(2, '0')).join('')}`;
};
