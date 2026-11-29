// A small valid episode for the tests.

export function episode(overrides = {}) {
  return structuredClone({
    schema: 1,
    slug: 'test-moon',
    title: 'Approaching the Test Moon',
    description: {
      intro: 'A slow approach.',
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
