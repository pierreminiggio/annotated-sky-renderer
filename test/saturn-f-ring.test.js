import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateEpisode } from '../lib/episode.js';
import { ringProfile, ringsOf } from '../lib/rings.js';
import { episode } from './fixtures.js';

// Saturn's A ring ends at 136,770 km, the Roche Division reaches 139,380 and the F ring lies at 139,826-140,612 km (PDS Rings Node), tau 0.01-0.2.
const body = {
  radiusKm: 58232,
  rings: {
    source: 'https://pds-rings.seti.org/saturn/saturn_rings_table.html', measured: true,
    bands: [
      { id: 'a', innerKm: 122340, outerKm: 136780, opacity: 0.5 },
      { id: 'f', innerKm: 139826, outerKm: 140612, opacity: 0.1 },
    ],
  },
};

test('measured rings may leave a gap between two bands (the Roche Division) and the narrow outermost band is not faded away', () => {
  const rings = ringsOf(body);
  const n = 2048;
  const at = (km) => ringProfile(rings, n)[Math.floor(((km - rings.innerKm) / (rings.outerKm - rings.innerKm)) * n)];

  assert.ok(at(139100) < 0.01, 'the gap is empty');
  assert.ok(at(140219) > 0.07, `the F ring is drawn near its true opacity (${at(140219)})`);
  assert.ok(at(130000) > 0.4);
});

test('the validator accepts a gap between bands of measured rings only', () => {
  const e = episode();
  e.body.rings = JSON.parse(JSON.stringify(body.rings));
  assert.deepEqual(validateEpisode(e).errors, []);

  e.body.rings.measured = false;
  e.body.rings.bands.forEach((b) => { b.opacity = 0.3; });
  assert.match(validateEpisode(e).errors.join('\n'), /bands touch/);
});
