// A small valid episode for the tests.

export function episode(overrides = {}) {
  return structuredClone({
    schema: 1,
    slug: 'test-moon',
    title: 'Approaching the Test Moon',
    description: {
      stop: 'the Test Moon',
      keywordsParagraph: 'Moon facts, space journey.',
      hashtags: ['#moon', '#space'],
      tags: ['moon facts'],
    },
    video: { width: 1920, height: 1080, fps: 30 },
    body: { name: 'Moon', radiusKm: 1737.4 },
    assets: {
      color: { url: 'https://example.com/color.tif', license: 'Public domain', credit: 'NASA SVS', sha256: '' },
    },
    chapters: [
      {
        id: 'one',
        title: 'Far away',
        duration: 20,
        mood: 'calm',
        camera: { from: { altitudeKm: 100000, lonDeg: 0, latDeg: 0 }, to: { altitudeKm: 10000, lonDeg: 20, latDeg: 10 }, ease: 'linear' },
        lines: [
          { at: 1, text: '> TARGET: THE MOON', kind: 'title' },
          { at: 4, text: '> DISTANCE 384,400 KM', kind: 'fact', source: 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html' },
        ],
      },
      {
        id: 'two',
        title: 'Closer',
        duration: 20,
        mood: 'wonder',
        camera: { from: { altitudeKm: 10000, lonDeg: 20, latDeg: 10 }, to: { altitudeKm: 1000, lonDeg: 40, latDeg: 0 }, ease: 'inOutSine' },
        lines: [{ at: 2, text: '> ALTITUDE FALLING', kind: 'status' }],
      },
      {
        id: 'three',
        title: 'Low orbit',
        duration: 20,
        mood: 'deep',
        camera: { from: { altitudeKm: 1000, lonDeg: 40, latDeg: 0 }, to: { altitudeKm: 500, lonDeg: 90, latDeg: -20 }, ease: 'outCubic' },
        lines: [],
      },
    ],
    ...overrides,
  });
}

/**
 * Adds a second body, Vesta, to an episode of the Moon fixture, reached with no cut: the last chapter leaves the Moon, turns to face
 * Vesta, and a chapter around Vesta follows. Vesta is 1,000,000 km away (centre to centre) and first meets the camera at 600,000 km.
 */
export const VESTA_ROUTE_KM = 1000000;
export const VESTA_FIRST_KM = 600000;

export function addVesta(e, { sun = [-5, -1, 3] } = {}) {
  e.bodies = {
    vesta: {
      name: 'Vesta',
      radiusKm: 262.5,
      axesKm: [281, 226.5, 281],
      palette: 'rock',
      sun,
      route: { from: { name: 'MOON', kind: 'moon' }, to: { name: 'VESTA' }, distanceKm: VESTA_ROUTE_KM },
      enlarge: { startDiscFraction: 0.2, naturalBelowKm: 1500 },
    },
  };
  const last = e.chapters.at(-1);
  const handover = VESTA_ROUTE_KM - e.body.radiusKm - VESTA_FIRST_KM - 262.5;
  last.ahead = { body: 'vesta' };
  last.enlarge = { startDiscFraction: 0.04, naturalBelowKm: 1500, startAltitudeKm: handover };
  last.camera = { from: last.camera.from, to: { altitudeKm: handover, lonDeg: 40, latDeg: 0 }, ease: 'linear' };
  last.looks = [{ at: 5, turn: 8, yawDeg: 180, stay: true }];
  e.chapters.push({ id: 'four', title: 'Vesta far', duration: 20, mood: 'wonder', body: 'vesta', camera: { from: { altitudeKm: VESTA_FIRST_KM, lonDeg: -140, latDeg: 0 }, to: { altitudeKm: 20000, lonDeg: -140, latDeg: -40 }, ease: 'linear' }, lines: [] });

  return e;
}
