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
