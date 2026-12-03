import assert from 'node:assert/strict';
import { test } from 'node:test';
import { asteroidRadiusKm, asteroidShade, asteroidShape } from '../lib/asteroid.js';

const EROS = [34.4, 11.2, 11.2];
const dirs = [];

for (let i = 0; i < 400; i++) {
  const z = Math.cos(Math.acos(1 - (2 * (i + 0.5)) / 400));
  const phi = i * 2.399963;
  const ring = Math.sqrt(1 - z * z);
  dirs.push([ring * Math.cos(phi), ring * Math.sin(phi), z]);
}

test('the shape is deterministic', () => {
  const a = asteroidShape('eros', EROS);
  const b = asteroidShape('eros', EROS);
  assert.deepEqual(a, b);
  assert.notDeepEqual(asteroidShape('other', EROS), a);
});

test('the asteroid is as long and as wide as the published size, give or take its lumps', () => {
  const shape = asteroidShape('eros', EROS);
  const along = (dir) => asteroidRadiusKm(shape, dir);
  const length = along([1, 0, 0]) + along([-1, 0, 0]);
  const width = along([0, 1, 0]) + along([0, -1, 0]);
  assert.ok(length > 0.85 * 34.4 && length < 1.15 * 34.4, `length ${length}`);
  assert.ok(width > 0.7 * 11.2 && width < 1.3 * 11.2, `width ${width}`);
  assert.ok(length / width > 2.2, 'clearly elongated');
});

test('it is a solid body: every radius is positive and none is wildly out of the ellipsoid', () => {
  const shape = asteroidShape('eros', EROS);

  for (const dir of dirs) {
    const r = asteroidRadiusKm(shape, dir);
    assert.ok(r > 3 && r < 20, `radius ${r}`);
  }
});

test('it has a waist: narrower across the middle than a plain ellipsoid, and lumpy rather than smooth', () => {
  const shape = asteroidShape('eros', EROS);
  const plain = asteroidShape('eros', EROS, { lumps: 0, craters: 0, waist: 0 });
  assert.ok(asteroidRadiusKm(shape, [0, 1, 0]) < asteroidRadiusKm(plain, [0, 1, 0]) * 0.97 || asteroidRadiusKm(shape, [0, 0, 1]) < asteroidRadiusKm(plain, [0, 0, 1]) * 0.97);
  const radii = dirs.map((d) => asteroidRadiusKm(shape, d) / asteroidRadiusKm(plain, d));
  assert.ok(Math.max(...radii) - Math.min(...radii) > 0.12, 'the surface departs from the ellipsoid by more than 12%');
});

test('craters make dents: the radius is smaller at a crater centre', () => {
  const shape = asteroidShape('eros', EROS, { lumps: 0, waist: 0 });
  const crater = shape.craters[0];
  const plain = asteroidShape('eros', EROS, { lumps: 0, craters: 0, waist: 0 });
  assert.ok(asteroidRadiusKm(shape, crater.dir) < asteroidRadiusKm(plain, crater.dir) * 0.99);
});

test('shade (the brightness of the surface) is between 0 and 1 and varies', () => {
  const shape = asteroidShape('eros', EROS);
  const shades = dirs.map((d) => asteroidShade(shape, d));
  assert.ok(shades.every((s) => s >= 0 && s <= 1));
  assert.ok(Math.max(...shades) - Math.min(...shades) > 0.2);
});
