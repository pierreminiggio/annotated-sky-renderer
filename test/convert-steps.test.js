import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conversionFor, conversionSteps } from '../lib/convert.js';

const west0 = { positive: 'west', leftEdgeDeg: 0 };

test('a plain conversion is one step, as before, and conversionFor still returns it', () => {
  const asset = { convert: { tool: 'vips', width: 1000 } };
  const { steps, temps } = conversionSteps(asset, 'in.tif', 'out.jpg');
  assert.equal(steps.length, 1);
  assert.deepEqual(temps, []);
  assert.deepEqual(steps[0], conversionFor(asset, 'in.tif', 'out.jpg'));
});

test('vips mirrors a west-positive map and rolls it, in steps, through intermediate files (a grey map is fine)', () => {
  const { steps, temps } = conversionSteps({ convert: { tool: 'vips', width: 8192, height: 4096, longitude: west0 } }, 'in.tif', 'public/t.jpg');
  assert.deepEqual(steps.map((s) => [s.command, s.args[0]]), [['vips', 'thumbnail'], ['vips', 'flip'], ['vips', 'wrap'], ['vips', 'copy']]);
  assert.equal(temps.length, 3);
  assert.deepEqual(steps[0].args, ['thumbnail', 'in.tif', temps[0], '8192', '--height', '4096', '--size', 'force']);
  assert.deepEqual(steps[1].args, ['flip', temps[0], temps[1], 'horizontal']);
  // west, left edge 0: shift 4096 columns, so a left roll of half the map is x = width - shift = 4096
  assert.deepEqual(steps[2].args, ['wrap', temps[1], temps[2], '--x', '4096', '--y', '0']);
  assert.deepEqual(steps[3].args, ['copy', temps[2], 'public/t.jpg[Q=92]']);
});

test('an east-positive map is only rolled, and one that needs no roll is only converted', () => {
  const east0 = conversionSteps({ convert: { tool: 'vips', width: 8, height: 4, longitude: { positive: 'east', leftEdgeDeg: 0 } } }, 'in.tif', 'o.jpg');
  assert.deepEqual(east0.steps.map((s) => s.args[0]), ['thumbnail', 'wrap', 'copy']);
  const none = conversionSteps({ convert: { tool: 'vips', width: 8, height: 4, longitude: { positive: 'east', leftEdgeDeg: -180 } } }, 'in.tif', 'o.jpg');
  assert.equal(none.steps.length, 1);
});

test('conversionFor refuses what needs several steps, and ffmpeg stays one step', () => {
  assert.throws(() => conversionFor({ convert: { tool: 'vips', width: 4, height: 2, longitude: west0 } }, 'a.tif', 'a.jpg'), /conversionSteps/);
  assert.equal(conversionSteps({ convert: { width: 8, height: 4, longitude: west0 } }, 'a.tif', 'a.jpg').steps.length, 1);
});
