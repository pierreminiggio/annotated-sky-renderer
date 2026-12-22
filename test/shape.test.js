import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseVertexFacet, shapeExtent } from '../lib/shape.js';

// A tetrahedron-ish solid in the layouts a vertex-facet table (PDS "ver...q.tab", DAMIT) comes in.
const vertices = [[0, 0, 0], [10, 0, 0], [0, 4, 0], [0, 0, 2]];
const facets = [[1, 3, 2], [1, 2, 4], [1, 4, 3], [2, 3, 4]]; // 1-based

const table = ({ ids, base = 1, header = `${vertices.length} ${facets.length}` }) =>
  [
    `   ${header}`,
    ...vertices.map((v, i) => `${ids ? `${i + 1} ` : ''} ${v.map((x) => x.toFixed(6)).join(' ')}`),
    ...facets.map((f, i) => `${ids ? `${i + 1} ` : ''} ${f.map((k) => k - 1 + base).join(' ')}`),
  ].join('\n') + '\n';

test('a vertex-facet table without id columns is read: vertices, then triangular plates', () => {
  const s = parseVertexFacet(table({ ids: false }));
  assert.equal(s.positions.length, 12);
  assert.equal(s.indices.length, 12);
  assert.deepEqual([...s.positions.slice(3, 6)], [10, 0, 0]);
  assert.deepEqual([...s.indices.slice(0, 3)], [0, 2, 1], 'indices are 0-based in the result');
});

test('id columns and a 0-based numbering give the same solid', () => {
  const plain = parseVertexFacet(table({ ids: false }));

  for (const variant of [{ ids: true }, { ids: true, base: 0 }, { ids: false, base: 0 }]) {
    const s = parseVertexFacet(table(variant));
    assert.deepEqual([...s.positions], [...plain.positions], JSON.stringify(variant));
    assert.deepEqual([...s.indices], [...plain.indices], JSON.stringify(variant));
  }
});

test('blank lines, Windows line ends and exponent notation are fine', () => {
  const text = table({ ids: true }).replace(/\n/g, '\r\n').replace('10.000000', '1.0e1') + '\r\n\r\n';
  assert.equal(parseVertexFacet(text).positions[3], 10);
});

test('a file of the wrong kind is refused with a clear message', () => {
  assert.throws(() => parseVertexFacet('256\n1 2 3\n4 5 6\n'), /ICQ|one number/i, 'an ICQ file (Q on the first line)');
  assert.throws(() => parseVertexFacet(table({ ids: false, header: '5 4' })), /expected 5 vertices/i, 'the counts do not match');
  assert.throws(() => parseVertexFacet(table({ ids: false }).replace('1 3 2', '1 3 99')), /vertex 99/i, 'a plate points past the vertices');
  assert.throws(() => parseVertexFacet(table({ ids: false }).replace('10.000000', 'abc')), /not a number/i);
  assert.throws(() => parseVertexFacet(''), /empty/i);
});

test('the extent of a shape along each axis, for checking it against the published size', () => {
  const s = parseVertexFacet(table({ ids: false }));
  assert.deepEqual(shapeExtent(s.positions), { size: [10, 4, 2], centre: [5, 2, 1], longest: 10 });
});

test('a one-line description of a shape file for the download log: counts and size', async () => {
  const { describeShape } = await import('../lib/shape.js');
  assert.equal(describeShape(table({ ids: false })), '4 vertices, 4 plates, 10.0 x 4.0 x 2.0 km');
});

// A UV sphere, with an optional dent: the stand-in for a cratered body.
const sphereWithDent = (dentDepth) => {
  const rings = 24;
  const slices = 48;
  const positions = [];
  const indices = [];

  for (let i = 0; i <= rings; i++) {
    for (let j = 0; j < slices; j++) {
      const theta = (i / rings) * Math.PI;
      const phi = (j / slices) * 2 * Math.PI;
      const dir = [Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi)];
      const inDent = i === 12 && j === 0;
      const r = inDent ? 1 - dentDepth : 1;
      positions.push(dir[0] * r, dir[1] * r, dir[2] * r);
    }
  }

  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < slices; j++) {
      const a = i * slices + j;
      const b = i * slices + ((j + 1) % slices);
      const c = (i + 1) * slices + j;
      const d = (i + 1) * slices + ((j + 1) % slices);
      indices.push(a, c, b, b, c, d);
    }
  }

  return { positions: new Float32Array(positions), indices: new Uint32Array(indices), dentVertex: 12 * slices };
};

test('relief: a smooth sphere has none, a pit is negative and the rim around it is not', async () => {
  const { reliefOf } = await import('../lib/shape.js');
  const flat = sphereWithDent(0);
  const flatRelief = reliefOf(flat.positions, flat.indices);
  assert.equal(flatRelief.length, flat.positions.length / 3);
  assert.ok(Math.max(...flatRelief.map(Math.abs)) < 1e-3);

  const pit = sphereWithDent(0.08);
  const relief = reliefOf(pit.positions, pit.indices);
  assert.ok(relief[pit.dentVertex] < -0.3, `the pit reads as a pit: ${relief[pit.dentVertex]}`);
  assert.ok(Math.min(...relief) === relief[pit.dentVertex], 'the pit is the lowest point');
  assert.ok(relief.every((x) => x >= -1 && x <= 1), 'relief stays within -1 and 1');
});
