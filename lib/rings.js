// A ring system around a body (Jupiter's: halo, main ring, two gossamer rings). The bands are data in the episode
// (`body.rings`, radii in km from the centre, with the page they come from); the renderer draws one flat disc in the
// equatorial plane whose opacity follows `ringProfile`. Jupiter's rings are extremely faint, so `opacity` is a drawing
// choice (not a measurement) and the episode says the rings are drawn brighter than they are.

/** The bands of `body.rings` in km and in body radii (the unit of the scene), or null when the body has no rings. */
export function ringsOf(body) {
  const rings = body?.rings;

  if (!rings || !Array.isArray(rings.bands) || rings.bands.length === 0) {
    return null;
  }

  const bands = rings.bands.map((band) => ({ ...band, innerRadii: band.innerKm / body.radiusKm, outerRadii: band.outerKm / body.radiusKm }));
  const innerKm = bands[0].innerKm;
  const outerKm = bands[bands.length - 1].outerKm;

  return { source: rings.source, color: rings.color, measured: rings.measured === true, bands, innerKm, outerKm, innerRadii: innerKm / body.radiusKm, outerRadii: outerKm / body.radiusKm };
}

const EDGE = 0.04; // the first and last 4% of the span fade to nothing: a ring has no hard outer edge in a picture this size
const EDGE_MEASURED = 0.002; // measured rings keep their narrow outer ring (Saturn's F ring) and their sharp edges
const SOFTEN_MEASURED = 0.001;
const SOFTEN = 0.006; // half-width of the blur that joins one band to the next (a share of the span)

/** The opacity at `samples` evenly spaced radii from the inner to the outer edge: each band's opacity, blurred where bands meet, faded at both ends. */
export function ringProfile(rings, samples) {
  const edge = rings.measured ? EDGE_MEASURED : EDGE;
  const soften = rings.measured ? SOFTEN_MEASURED : SOFTEN;
  const span = rings.outerKm - rings.innerKm;
  const raw = Array.from({ length: samples }, (_, i) => {
    const km = rings.innerKm + ((i + 0.5) / samples) * span;
    const band = rings.bands.find((b) => km >= b.innerKm && km < b.outerKm);

    return band ? band.opacity : 0;
  });
  const half = Math.max(1, Math.round(soften * samples));

  return raw.map((_, i) => {
    let sum = 0;
    let count = 0;

    for (let k = -half; k <= half; k++) {
      const j = Math.min(samples - 1, Math.max(0, i + k));
      sum += raw[j];
      count++;
    }

    const t = i / (samples - 1);
    const taper = Math.min(1, t / edge, (1 - t) / edge);

    return (sum / count) * taper * taper * (3 - 2 * taper); // smoothstep taper
  });
}
