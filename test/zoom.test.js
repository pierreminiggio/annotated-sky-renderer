import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hudLayout, intersects, zoomRect } from '../lib/layout.js';
import { ZOOM_SECONDS, activeZooms } from '../lib/overlays.js';
import { hiddenByBody, moonPosition } from '../lib/sky.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);
const phobos = { id: 'phobos', orbitKm: 9376, sizeKm: [26.8, 22.4, 18.4], phaseDeg: 0, degPerSecond: 3 };

test('a moon circles the body in its equatorial plane at the radius of its orbit', () => {
  const [x, y, z] = moonPosition(phobos, 3389.5, 0);
  near(x, 0);
  near(y, 0);
  near(z, 9376 / 3389.5);
  const [x2, , z2] = moonPosition(phobos, 3389.5, 30); // 90 degrees later
  near(x2, 9376 / 3389.5, 1e-9);
  near(z2, 0, 1e-9);
  near(Math.hypot(...moonPosition({ ...phobos, phaseDeg: 40 }, 3389.5, 7)), 9376 / 3389.5, 1e-9);
});

test('a moon behind the body is hidden, a moon beside it or in front of it is not', () => {
  const eye = [0, 0, 5];
  assert.ok(hiddenByBody(eye, [0, 0, -3]));
  assert.ok(!hiddenByBody(eye, [0, 3, 0]));
  assert.ok(!hiddenByBody(eye, [0, 0, 2]));
  assert.ok(!hiddenByBody(eye, [3, 0, -3]), 'behind, but well to the side');
});

test('a zoom screen is up from its start time, fades in and out, and names its object and corner', () => {
  const chapter = { zooms: [{ object: 'jupiter', at: 10, duration: 8, corner: 'top-left' }, { object: 'phobos', at: 30 }] };
  assert.deepEqual(activeZooms(chapter, 9.9), []);
  const a = activeZooms(chapter, 10.1);
  assert.equal(a.length, 1);
  assert.equal(a[0].object, 'jupiter');
  assert.equal(a[0].corner, 'top-left');
  assert.ok(a[0].alpha > 0 && a[0].alpha < 1, 'fading in');
  assert.equal(activeZooms(chapter, 14)[0].alpha, 1);
  assert.ok(activeZooms(chapter, 17.9)[0].alpha < 1, 'fading out');
  assert.deepEqual(activeZooms(chapter, 18.1), []);
  assert.equal(activeZooms(chapter, 30 + ZOOM_SECONDS - 0.1).length, 1, 'default duration');
  assert.equal(activeZooms(chapter, 30.5)[0].corner, 'top-left', 'default corner');
  assert.deepEqual(activeZooms({}, 5), []);
});

test('the zoom screen sits in a top corner, inside the picture, clear of the other HUD panels', () => {
  for (const [w, h] of [[1920, 1080], [1280, 720]]) {
    const layout = hudLayout(w, h, 4);

    for (const corner of ['top-left', 'top-right']) {
      const z = zoomRect(w, h, corner);
      assert.ok(z.x > 0 && z.y > 0 && z.x + z.w < w && z.y + z.h < h, `${corner} ${w}x${h}`);
      assert.ok(![layout.rec, layout.title, layout.gps, layout.log].some((p) => intersects(z, p)), `${corner} ${w}x${h} overlaps a panel`);
      assert.ok(z.picture.y >= z.y && z.picture.y + z.picture.h <= z.y + z.h, 'the picture is inside the screen');
    }

    const left = zoomRect(w, h, 'top-left');
    const right = zoomRect(w, h, 'top-right');
    assert.ok(left.x < w / 2 && right.x > w / 2);
    assert.equal(left.w, right.w);
  }
});
