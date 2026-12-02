import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Ambient } from '../lib/audio/ambient.js';
import { addEvents, sfxEvents, waveforms } from '../lib/audio/sfx.js';
import { soundtrackBlocks } from '../lib/audio/soundtrack.js';
import { SAMPLE_RATE, WavWriter, decodeWav, encodeWav } from '../lib/audio/wav.js';
import { compile } from '../lib/timeline.js';
import { episode } from './fixtures.js';

function all(ambient) {
  const parts = [];

  for (;;) {
    const block = ambient.next(SAMPLE_RATE);

    if (block.length === 0) {
      return Float32Array.from(parts.flatMap((p) => [...p]));
    }

    parts.push(block);
  }
}

const stats = (samples) => {
  let peak = 0;
  let energy = 0;
  let jump = 0;

  samples.forEach((s, i) => {
    peak = Math.max(peak, Math.abs(s));
    energy += s * s;
    jump = Math.max(jump, i === 0 ? 0 : Math.abs(s - samples[i - 1]));
  });

  return { peak, rms: Math.sqrt(energy / samples.length), jump };
};

test('a WAV round-trips and has a proper header', () => {
  const samples = Int16Array.from([0, 1000, -1000, 32767, -32768]);
  const wav = encodeWav(samples);

  assert.equal(wav.toString('latin1', 0, 4), 'RIFF');
  assert.equal(wav.toString('latin1', 8, 12), 'WAVE');
  assert.equal(wav.readUInt32LE(24), 44100);
  assert.deepEqual([...decodeWav(wav)], [...samples]);
  assert.throws(() => decodeWav(Buffer.from('nope')), /Not a 16-bit mono WAV/);
});

test('the streaming writer patches the header at the end', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'wav-')), 'a.wav');
  const writer = new WavWriter(file);
  writer.write(Int16Array.from([1, 2, 3]));
  writer.write(Int16Array.from([4, 5]));
  writer.close();

  assert.deepEqual([...decodeWav(fs.readFileSync(file))], [1, 2, 3, 4, 5]);
  assert.equal(fs.readFileSync(file).readUInt32LE(40), 10);
});

test('the ambient pad has the requested length, is audible but quiet, fades in and out and never jumps', () => {
  const samples = all(new Ambient({ seed: 'moon', duration: 40, moods: [{ fromSec: 0, mood: 'calm' }] }));
  const { peak, rms, jump } = stats(samples);

  assert.equal(samples.length, 40 * SAMPLE_RATE);
  assert.ok(peak < 0.5, `peak ${peak}`);
  assert.ok(rms > 0.03, `rms ${rms}`);
  assert.ok(jump < 0.05, `jump ${jump}`);
  assert.ok(Math.abs(samples[0]) < 0.01);
  assert.ok(Math.abs(samples[samples.length - 1]) < 0.01);
});

test('the pad stays clean through a chord change and across every mood', () => {
  for (const mood of ['calm', 'wonder', 'deep']) {
    const { peak, jump } = stats(all(new Ambient({ seed: 'x', duration: 70, moods: [{ fromSec: 0, mood }] })));

    assert.ok(peak < 0.5, `${mood} peak ${peak}`);
    assert.ok(jump < 0.05, `${mood} jump ${jump}`);
  }
});

test('the same seed gives the same sound, another seed another, and blocks do not change it', () => {
  const spec = { seed: 'a', duration: 10, moods: [{ fromSec: 0, mood: 'calm' }] };
  const one = all(new Ambient(spec));
  const again = new Ambient(spec).next(10 * SAMPLE_RATE);

  assert.deepEqual(one, again);
  assert.notDeepEqual(one, all(new Ambient({ ...spec, seed: 'b' })));
  assert.notDeepEqual(one, all(new Ambient({ ...spec, moods: [{ fromSec: 0, mood: 'wonder' }] })));
});

test('there is nothing after the end', () => {
  const ambient = new Ambient({ seed: 'a', duration: 1.5, moods: [] });

  assert.equal(ambient.next(SAMPLE_RATE).length, SAMPLE_RATE);
  assert.equal(ambient.next(SAMPLE_RATE).length, 22050);
  assert.equal(ambient.next(SAMPLE_RATE).length, 0);
});

test('the sound effects: a tick per typed character, a ping per fact, a whoosh per chapter', () => {
  const e = episode();
  const events = sfxEvents(compile(e), e);
  const count = (kind) => events.filter((event) => (kind === 'tick' ? event.kind.startsWith('tick') : event.kind === kind)).length;

  assert.equal(count('whoosh'), 3);
  assert.equal(count('ping'), 1);
  assert.equal(count('tick'), '> TARGET: THE MOON'.replace(/ /g, '').length + '> DISTANCE 384,400 KM'.replace(/ /g, '').length + '> ALTITUDE FALLING'.replace(/ /g, '').length);
  assert.deepEqual(events.map((x) => x.t), [...events.map((x) => x.t)].sort((a, b) => a - b));
  assert.equal(events[0].kind, 'whoosh');
});

test('events are added into the block they fall in, even when they straddle two', () => {
  const shapes = { tick: Float32Array.from([1, 1, 1, 1]), ping: new Float32Array(0), whoosh: new Float32Array(0) };
  const first = new Float32Array(10);
  const second = new Float32Array(10);
  const event = [{ t: 8 / SAMPLE_RATE, kind: 'tick' }];

  addEvents(first, 0, event, shapes);
  addEvents(second, 10, event, shapes);

  assert.deepEqual([...first], [0, 0, 0, 0, 0, 0, 0, 0, 1, 1]);
  assert.deepEqual([...second], [1, 1, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.ok(waveforms().ping.length > waveforms().tick.length);
});

test('the soundtrack of an episode covers its whole length, deterministically, with the sounds in it', () => {
  const e = episode();
  const timeline = compile(e);
  const blocks = [...soundtrackBlocks(e, timeline)];
  const length = blocks.reduce((n, b) => n + b.length, 0);
  const again = [...soundtrackBlocks(e, timeline)];

  assert.equal(length, 60 * SAMPLE_RATE);
  assert.deepEqual(blocks, again);

  const plain = [...soundtrackBlocks({ ...e, chapters: e.chapters.map((c) => ({ ...c, lines: [] })) }, timeline)];
  assert.notDeepEqual(blocks[1], plain[1], 'the typed line of the first seconds is audible');
});

test('extra instruments are off by default and leave the music before their entry untouched', () => {
  const spec = { seed: 'layers', duration: 60, moods: [{ fromSec: 0, mood: 'calm' }] };
  const plain = all(new Ambient(spec));
  const layered = all(new Ambient({ ...spec, layers: { bass: 0.5, pads: 0.75 } }));
  assert.equal(plain.length, layered.length);

  const bassStart = 30 * SAMPLE_RATE;

  for (let i = 0; i < bassStart; i += 997) {
    assert.equal(layered[i], plain[i]);
  }

  let differs = false;

  for (let i = bassStart + 20 * SAMPLE_RATE; i < bassStart + 25 * SAMPLE_RATE; i += 101) {
    differs ||= layered[i] !== plain[i];
  }

  assert.ok(differs, 'the bass is heard after its entry');
});

test('the extra instruments stay far below the pad and never clip or click', () => {
  const spec = { seed: 'layers', duration: 100, moods: [{ fromSec: 0, mood: 'wonder' }] };
  const plain = all(new Ambient(spec));
  const layered = all(new Ambient({ ...spec, layers: { bass: 0.5, pads: 0.75 } }));
  let base = 0;
  let added = 0;
  let peak = 0;
  let step = 0;

  for (let i = 80 * SAMPLE_RATE; i < 100 * SAMPLE_RATE; i++) {
    base += plain[i] ** 2;
    added += (layered[i] - plain[i]) ** 2;
    peak = Math.max(peak, Math.abs(layered[i]));
    step = Math.max(step, Math.abs(layered[i] - layered[i - 1]));
  }

  assert.ok(Math.sqrt(added / base) < 0.5, 'added instruments at least 6 dB under the pad');
  assert.ok(peak < 0.7);
  assert.ok(step < 0.05);
});

test('typing sounds fall exactly on the video frame where their character appears', () => {
  const e = episode();
  const timeline = compile(e);
  const events = sfxEvents(timeline, e);

  for (const event of events) {
    const frame = event.t * timeline.fps;
    assert.ok(Math.abs(frame - Math.round(frame)) < 1e-6, `${event.t} is on the frame grid`);
  }

  // 'A' of the first line of chapter one is typed from 1 s: the first tick is on frame 30 (not before the text).
  const firstTick = events.find((event) => event.kind.startsWith('tick'));
  assert.equal(Math.round(firstTick.t * timeline.fps), 30);
});

test('a character is never heard before it is seen', async () => {
  const { typedLength } = await import('../lib/hud.js');
  const e = episode();
  const timeline = compile(e);
  const line = e.chapters[0].lines[1];
  const ticks = sfxEvents(timeline, e).filter((event) => event.kind.startsWith('tick') && event.t >= line.at && event.t < line.at + 1);
  let index = 0;

  [...line.text].forEach((char, i) => {
    if (char === ' ') {
      return;
    }

    const heard = ticks[index++].t;
    // the first frame on which the text shows this character
    const seen = Math.ceil((line.at + i / 34) * 30 - 1e-6) / 30;
    assert.ok(typedLength(line.text, heard + 1e-9, line.at) >= i + 1, `character ${i} is visible when its tick plays`);
    assert.ok(heard >= seen - 1e-9, 'not before the frame that shows it');
    assert.ok(heard - (line.at + i / 34) < 1 / 30 + 1e-9, 'and not a frame late either');
  });
});

test('the soundtrack brings the bass in at one third and the second pad at two thirds', async () => {
  const { LAYERS } = await import('../lib/audio/soundtrack.js');
  assert.equal(LAYERS.bass, 1 / 3);
  assert.equal(LAYERS.pads, 2 / 3);
});
