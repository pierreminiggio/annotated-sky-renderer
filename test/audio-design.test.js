import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Ambient, DETUNE_CENTS } from '../lib/audio/ambient.js';
import { fft, perceivedOffsetDb, sensitivityDb } from '../lib/audio/spectrum.js';
import { equalLoudnessGain, sfxEvents, waveforms } from '../lib/audio/sfx.js';
import { gainsToMix, momentaryLevel, parseIntegrated, parseMomentary } from '../lib/audio/loudness.js';
import { MIX } from '../lib/audio/mix.js';
import { SAMPLE_RATE } from '../lib/audio/wav.js';
import { compile } from '../lib/timeline.js';
import { episode } from './fixtures.js';

const tone = (hz, seconds = 0.5) => Float32Array.from({ length: Math.round(seconds * SAMPLE_RATE) }, (_, i) => Math.sin((2 * Math.PI * hz * i) / SAMPLE_RATE));

test('every note of the pads is three voices: the original and two others detuned by 14 cents up and down', () => {
  assert.equal(DETUNE_CENTS, 14);
  const ambient = new Ambient({ seed: 'moon', duration: 60, moods: [{ fromSec: 0, mood: 'calm' }] });
  const { frequencies } = ambient.chord(0);

  assert.equal(frequencies.length % 3, 0);

  for (let i = 0; i < frequencies.length; i += 3) {
    const [down, centre, up] = frequencies.slice(i, i + 3);
    assert.ok(Math.abs(1200 * Math.log2(centre / down) - 14) < 1e-6);
    assert.ok(Math.abs(1200 * Math.log2(up / centre) - 14) < 1e-6);
  }
});

test('the FFT finds the frequency of a tone', () => {
  const n = 4096;
  const re = Float64Array.from(tone(1000, n / SAMPLE_RATE).subarray(0, n));
  const im = new Float64Array(n);
  fft(re, im);
  let best = 0;

  for (let k = 1; k < n / 2; k++) {
    if (re[k] ** 2 + im[k] ** 2 > re[best] ** 2 + im[best] ** 2) {
      best = k;
    }
  }

  assert.ok(Math.abs((best * SAMPLE_RATE) / n - 1000) < 15);
});

test('the ear (equal-loudness contour, 40 phon) is most sensitive around 3-4 kHz and much less at low frequencies', () => {
  assert.ok(Math.abs(sensitivityDb(1000)) < 0.1);
  assert.ok(sensitivityDb(3150) > 3.5 && sensitivityDb(3150) < 6);
  assert.ok(sensitivityDb(100) < -20);
  assert.ok(perceivedOffsetDb(tone(3000)) > perceivedOffsetDb(tone(1000)) + 3);
});

test('sounds are balanced for the ear: a 3 kHz sound is turned down compared with a 1.5 kHz one', () => {
  assert.ok(equalLoudnessGain(tone(3000)) < equalLoudnessGain(tone(1500)) - 4);
  assert.ok(Math.abs(equalLoudnessGain(tone(1000))) < 0.2);
});

test('ticks: the first letter of each line (and sentence) has a tick twice as high and louder than the others', () => {
  const line = { at: 1, text: 'AB CD. EF', kind: 'fact' };
  const ep = episode();
  ep.chapters = [{ ...ep.chapters[0], lines: [line] }];
  const ticks = sfxEvents(compile(ep), ep).filter((e) => e.kind.startsWith('tick'));

  assert.deepEqual(ticks.map((e) => e.kind), ['tickFirst', 'tick', 'tick', 'tick', 'tick', 'tickFirst', 'tick']);

  const shapes = waveforms();
  const perceived = (a) => 10 * Math.log10(a.reduce((e, v) => e + v * v, 0)) + perceivedOffsetDb(a);
  assert.ok(perceived(shapes.tickFirst) - perceived(shapes.tick) > 8, 'to the ear, the following ticks are about 9 dB lower');
});

test('the first tick is one octave above the others', () => {
  const shapes = waveforms({ compensate: false });
  const count = (a) => a.reduce((n, v, i) => n + (i > 0 && Math.sign(v) !== Math.sign(a[i - 1]) && Math.sign(v) !== 0 ? 1 : 0), 0);
  assert.ok(Math.abs(count(shapes.tickFirst) / count(shapes.tick) - 2) < 0.35);
});

test('momentary loudness: parsed from ffmpeg, averaged in energy over the moments that are not silence', () => {
  const log = ['[Parsed_ebur128_0 @ 0x5] t: 0.0999773  TARGET:-23 LUFS    M:-120.7 S:-120.7     I: -70.0 LUFS       LRA:   0.0 LU', 't: 0.1  TARGET:-23 LUFS    M: -9999 S: -1 I: 0', 't: 0.2  TARGET:-23 LUFS    M: -20.0 S: -30.0     I: -22.0 LUFS', 't: 0.3  TARGET:-23 LUFS    M: -20.0 S: -30.0     I: -21.0 LUFS', '  Integrated loudness:\n    I:         -22.9 LUFS\n    Threshold: -33.0 LUFS'].join('\n');
  assert.deepEqual(parseMomentary(log), [-120.7, -9999, -20, -20]);
  assert.equal(parseIntegrated(log), -22.9);
  assert.ok(Math.abs(momentaryLevel([-120.7, -9999, -20, -20], -50) - -20) < 1e-9);
  assert.equal(momentaryLevel([-120, -90], -50), null);
});

test('the mix: effects sit a set number of LU below the music, then the whole is brought to the target loudness', () => {
  const { sfxDb, musicDb } = gainsToMix({ music: -25, sfx: -20, belowMusicLu: 3.5, headroomDb: 0 });
  // after the gains the effects (-20 + sfxDb) are 3.5 below the music (-25 + musicDb)
  assert.ok(Math.abs(-25 + musicDb - (-20 + sfxDb) - 3.5) < 1e-9);
  assert.equal(musicDb, 0);
  assert.ok(MIX.sfxBelowMusicLu > 0 && MIX.targetLufs <= -14 && MIX.targetLufs >= -22 && MIX.truePeakDb <= -1);
});

test('the intro: root note in the second octave', async () => {
  const { introFrequency } = await import('../lib/audio/ambient.js');
  assert.ok(Math.abs(introFrequency(65.41) - 65.41) < 0.01); // C
  assert.ok(Math.abs(introFrequency(130.81) - 65.41) < 0.01);
  assert.ok(Math.abs(introFrequency(55) - 110) < 0.01); // A: A2
  assert.ok(Math.abs(introFrequency(87.31) - 87.31) < 0.01); // F2
});

test('the intro is a low saw that dies out over 2 seconds at the start of the clip and changes nothing after', () => {
  const spec = { seed: 'moon', duration: 20, moods: [{ fromSec: 0, mood: 'calm' }] };
  const grab = (intro) => {
    const a = new Ambient({ ...spec, intro });
    const out = [];

    for (let s = 0; s < 20; s++) {
      out.push(...a.next(SAMPLE_RATE));
    }

    return Float32Array.from(out);
  };
  const withIntro = grab(true);
  const without = grab(false);
  const energy = (a, from, to) => a.slice(from * SAMPLE_RATE, to * SAMPLE_RATE).reduce((e, v) => e + v * v, 0);
  const diff = withIntro.map((v, i) => v - without[i]);

  assert.ok(energy(diff, 0, 1) > energy(diff, 1, 2) * 3, 'it is loudest at the start and decays');
  assert.ok(energy(diff, 0, 1) > 0);
  assert.equal(energy(diff, 3, 20), 0, 'nothing is left after 3 seconds');
  assert.ok(energy(diff, 0, 1) > 0.01 * energy(without, 0, 1), 'it is audible');
});

test('constant-power pan: centre is -3 dB on each side, 50% moves two thirds of the sound to one side', async () => {
  const { panGains, VOICE_PANS } = await import('../lib/audio/ambient.js');
  const centre = panGains(0);
  assert.ok(Math.abs(centre.left - centre.right) < 1e-12 && Math.abs(centre.left - Math.SQRT1_2) < 1e-12);
  const left = panGains(-0.5);
  assert.ok(left.left > left.right && Math.abs(left.left ** 2 + left.right ** 2 - 1) < 1e-12);
  assert.deepEqual(VOICE_PANS, [-0.5, 0, 0.5]);
  assert.ok(Math.abs(panGains(0.5).right - left.left) < 1e-12);
});

test('the music is stereo: left, centre (natural) and right voices; the mono version is the average of both sides', () => {
  const spec = { seed: 'moon', duration: 30, moods: [{ fromSec: 0, mood: 'calm' }], intro: false };
  const { left, right } = new Ambient(spec).nextStereo(SAMPLE_RATE * 10);
  const mono = new Ambient(spec).next(SAMPLE_RATE * 10);
  let different = 0;

  for (let i = 0; i < left.length; i++) {
    assert.ok(Math.abs((left[i] + right[i]) / 2 - mono[i]) < 1e-6);
    different += Math.abs(left[i] - right[i]) > 1e-4 ? 1 : 0;
  }

  assert.ok(different > left.length * 0.5, 'the two sides are not the same signal');
  const energy = (a) => a.reduce((e, v) => e + v * v, 0);
  assert.ok(Math.abs(10 * Math.log10(energy(left) / energy(right))) < 2, 'the image stays balanced: no side is much louder');
});

test('the stems are interleaved stereo and the interface sounds are centred', async () => {
  const { soundtrackStems } = await import('../lib/audio/soundtrack.js');
  const ep = episode();
  const { value } = soundtrackStems(ep, compile(ep)).next();
  assert.equal(value.music.length, SAMPLE_RATE * 2);
  assert.equal(value.sfx.length, SAMPLE_RATE * 2);

  for (let i = 0; i < value.sfx.length; i += 2) {
    assert.equal(value.sfx[i], value.sfx[i + 1]);
  }
});

test('stereo WAV files say so in their header', async () => {
  const { wavHeader } = await import('../lib/audio/wav.js');
  const header = wavHeader(1000, 2);
  assert.equal(header.readUInt16LE(22), 2);
  assert.equal(header.readUInt32LE(28), SAMPLE_RATE * 4);
  assert.equal(header.readUInt16LE(32), 4);
  assert.equal(wavHeader(1000).readUInt16LE(22), 1);
});

test('the chapter whoosh is a deep rumble (extra low-pass around 240 Hz) 3 dB under what it was', async () => {
  const { octaveBands } = await import('../lib/audio/spectrum.js');
  const shapes = waveforms();
  const bands = octaveBands(shapes.whoosh);
  const above = bands.filter((b) => b.hz >= 1000).reduce((s, b) => s + b.share, 0);
  assert.ok(above < 0.02, `${(above * 100).toFixed(1)}% of the whoosh is above 700 Hz`);
  const untrimmed = waveforms({ trim: false });
  const peak = (a) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  assert.ok(Math.abs(20 * Math.log10(peak(shapes.whoosh) / peak(untrimmed.whoosh)) + 3) < 0.05);
});

test('the ping that goes with the first tick is 6 dB lower', () => {
  const peak = (a) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  assert.ok(Math.abs(20 * Math.log10(peak(waveforms().ping) / peak(waveforms({ trim: false }).ping)) + 6) < 0.05);
});

test('the balance is measured on reference effects (no whoosh filter, no whoosh/ping trims), so trims stay trims', async () => {
  const { soundtrackStems } = await import('../lib/audio/soundtrack.js');
  const ep = episode();
  const stems = [...soundtrackStems(ep, compile(ep))];
  const energy = (a) => a.reduce((e, v) => e + v * v, 0);
  assert.ok(stems.every((s) => s.reference.length === s.sfx.length));
  assert.ok(stems.some((s) => energy(s.reference) !== energy(s.sfx)), 'the reference is not the same sound as the final effects');
  const total = (key) => stems.reduce((e, s) => e + energy(s[key]), 0);
  assert.ok(total('reference') > total('sfx'), 'the final effects are quieter than the reference (whoosh and ping turned down)');
});

test('the opening is a sub hit: its low-pass falls from 300 Hz to 50 Hz in 300 ms, fast first', async () => {
  const { introCutoff, INTRO_SWEEP } = await import('../lib/audio/ambient.js');
  assert.ok(Math.abs(introCutoff(0) - 300) < 1e-9);
  assert.ok(Math.abs(introCutoff(0.3) - 50) < 1e-9);
  assert.ok(Math.abs(introCutoff(5) - 50) < 1e-9, 'it stays at 50 Hz afterwards');
  const first = introCutoff(0) - introCutoff(0.05);
  const last = introCutoff(0.25) - introCutoff(0.3);
  assert.ok(first > 10 * last, 'most of the drop happens first');
  assert.ok(INTRO_SWEEP.q > Math.SQRT1_2 * 3, 'a higher Q than a plain filter');

  for (let t = 0; t < 0.3; t += 0.01) {
    assert.ok(introCutoff(t) >= introCutoff(t + 0.01) - 1e-9, 'it never rises');
  }
});

test('the sub hit: the sweep is audible (more highs at the start than at 300-600 ms), then it decays for 2 s without blowing up', async () => {
  const { introCutoff } = await import('../lib/audio/ambient.js');
  const spec = { seed: 'moon', duration: 60, moods: [{ fromSec: 0, mood: 'calm' }] };
  const withIntro = new Ambient({ ...spec, intro: true }).next(SAMPLE_RATE * 3);
  const without = new Ambient({ ...spec, intro: false }).next(SAMPLE_RATE * 3);
  const hit = withIntro.map((v, i) => v - without[i]);
  assert.ok(hit.every(Number.isFinite));
  const rms = (a, from, to) => Math.sqrt(a.slice(Math.round(from * SAMPLE_RATE), Math.round(to * SAMPLE_RATE)).reduce((e, v) => e + v * v, 0) / ((to - from) * SAMPLE_RATE));
  const peak = hit.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  assert.ok(peak < 0.2, `the hit peaks at ${peak.toFixed(3)}`);
  assert.ok(rms(hit, 0, 0.5) > rms(hit, 1, 1.5) * 2, 'it decays');
  assert.ok(rms(hit, 1.5, 2) > rms(hit, 2.5, 3) * 5 || rms(hit, 2.5, 3) < 1e-4, 'it is gone by 2.5 s');

  // zero crossings per second ~ twice the dominant frequency: the sound is clearly lower after the sweep
  const crossings = (a, from, to) => {
    let n = 0;

    for (let i = Math.round(from * SAMPLE_RATE) + 1; i < Math.round(to * SAMPLE_RATE); i++) {
      n += Math.sign(a[i]) !== Math.sign(a[i - 1]) ? 1 : 0;
    }

    return n / (to - from);
  };
  assert.ok(crossings(hit, 0.005, 0.06) > crossings(hit, 0.4, 0.9) * 1.1, 'higher in the first 60 ms than later');
  assert.ok(introCutoff(0.4) < 60);
});
