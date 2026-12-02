// A very basic spectrum analysis, to balance sounds for the human ear (Fletcher-Munson / equal-loudness contours).

// ISO 226:2003, 40 phon: the sound pressure level (dB) at which a pure tone at each frequency sounds as loud as 40 dB at 1 kHz.
const CONTOUR_40_PHON = [
  [20, 99.85], [25, 93.94], [31.5, 88.17], [40, 82.63], [50, 77.78], [63, 73.08], [80, 68.48], [100, 64.37], [125, 60.59],
  [160, 56.7], [200, 53.41], [250, 50.4], [315, 47.58], [400, 44.98], [500, 43.05], [630, 41.34], [800, 40.06], [1000, 40.01],
  [1250, 41.82], [1600, 42.51], [2000, 39.23], [2500, 36.51], [3150, 35.61], [4000, 36.65], [5000, 40.01], [6300, 45.83],
  [8000, 51.8], [10000, 54.28], [12500, 51.49],
];

/** How much more (+) or less (-) sensitive the ear is at `hz` than at 1 kHz, in dB (linear interpolation in log frequency). */
export function sensitivityDb(hz) {
  const reference = 40.01;
  const f = Math.min(12500, Math.max(20, hz));

  for (let i = 1; i < CONTOUR_40_PHON.length; i++) {
    const [f1, spl1] = CONTOUR_40_PHON[i];

    if (f <= f1) {
      const [f0, spl0] = CONTOUR_40_PHON[i - 1];
      const x = Math.log(f / f0) / Math.log(f1 / f0);

      return reference - (spl0 + (spl1 - spl0) * x);
    }
  }

  return reference - CONTOUR_40_PHON[CONTOUR_40_PHON.length - 1][1];
}

/** In-place radix-2 FFT (length: a power of two). */
export function fft(re, im) {
  const n = re.length;

  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;

    for (; j & bit; bit >>= 1) {
      j ^= bit;
    }

    j ^= bit;

    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }

  for (let len = 2; len <= n; len <<= 1) {
    const angle = (-2 * Math.PI) / len;

    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const wr = Math.cos(angle * k);
        const wi = Math.sin(angle * k);
        const a = i + k;
        const b = i + k + len / 2;
        const tr = re[b] * wr - im[b] * wi;
        const ti = re[b] * wi + im[b] * wr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }
}

/** Power per frequency bin of a sound (zero-padded to a power of two), up to Nyquist. */
export function powerSpectrum(samples, sampleRate) {
  let n = 1024;

  while (n < samples.length) {
    n <<= 1;
  }

  const re = new Float64Array(n);
  const im = new Float64Array(n);
  samples.forEach((s, i) => {
    re[i] = s;
  });
  fft(re, im);
  const bins = [];

  for (let k = 1; k < n / 2; k++) {
    bins.push({ hz: (k * sampleRate) / n, power: re[k] ** 2 + im[k] ** 2 });
  }

  return bins;
}

/** Octave bands (centre frequency and share of the energy) of a sound: the "very basic spectrum". */
export function octaveBands(samples, sampleRate = 44100, centres = [125, 250, 500, 1000, 2000, 4000, 8000]) {
  const bins = powerSpectrum(samples, sampleRate);
  const total = bins.reduce((sum, b) => sum + b.power, 0) || 1;

  return centres.map((hz) => ({
    hz,
    share: bins.filter((b) => b.hz >= hz / Math.SQRT2 && b.hz < hz * Math.SQRT2).reduce((sum, b) => sum + b.power, 0) / total,
  }));
}

/**
 * How much louder (+) or quieter (-) than a 1 kHz tone of the same energy a sound seems to the ear: the ear's sensitivity at
 * each frequency, averaged in energy over the spectrum of the sound.
 */
export function perceivedOffsetDb(samples, sampleRate = 44100) {
  const bins = powerSpectrum(samples, sampleRate);
  let weighted = 0;
  let total = 0;

  for (const { hz, power } of bins) {
    weighted += power * 10 ** (sensitivityDb(hz) / 10);
    total += power;
  }

  return total === 0 ? 0 : 10 * Math.log10(weighted / total);
}
