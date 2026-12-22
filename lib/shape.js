// A real shape model: the vertex-facet table the Planetary Data System publishes for small bodies (Gaskell's Eros and Phobos
// models, DAMIT-style files): a first line with the number of vertices and of triangular plates, then one line per vertex
// (x y z in km, in the body's own axes, optionally preceded by an id) and one line per plate (three vertex numbers, optionally
// preceded by an id, numbered from 1 or from 0). Pure and strict: a file of another kind is refused, not guessed at.

const numbersOf = (line, lineNumber) =>
  line
    .trim()
    .split(/\s+/)
    .map((token) => {
      const x = Number(token);

      if (!Number.isFinite(x)) {
        throw new Error(`Shape file, line ${lineNumber}: "${token}" is not a number.`);
      }

      return x;
    });

/**
 * @param {string} text
 * @returns {{positions: Float32Array, indices: Uint32Array}} indices are 0-based
 */
export function parseVertexFacet(text) {
  const lines = text.split(/\r?\n/).map((l, i) => ({ text: l, number: i + 1 })).filter((l) => l.text.trim() !== '');

  if (lines.length === 0) {
    throw new Error('Shape file is empty.');
  }

  const header = numbersOf(lines[0].text, lines[0].number);

  if (header.length !== 2) {
    throw new Error('Shape file: the first line must hold two numbers (vertices and plates). One number is the resolution Q of an ICQ file (quad...q.tab): use the vertex-facet file (ver...q.tab).');
  }

  const [vertexCount, plateCount] = header;

  if (lines.length !== 1 + vertexCount + plateCount) {
    throw new Error(`Shape file: expected ${vertexCount} vertices and ${plateCount} plates (${1 + vertexCount + plateCount} lines), found ${lines.length - 1} lines.`);
  }

  const positions = new Float32Array(vertexCount * 3);

  for (let i = 0; i < vertexCount; i++) {
    const values = numbersOf(lines[1 + i].text, lines[1 + i].number);

    if (values.length < 3) {
      throw new Error(`Shape file, line ${lines[1 + i].number}: a vertex needs x y z.`);
    }

    positions.set(values.slice(-3), i * 3); // the last three: an id column may come first
  }

  const indices = new Uint32Array(plateCount * 3);
  let smallest = Infinity;

  for (let i = 0; i < plateCount; i++) {
    const line = lines[1 + vertexCount + i];
    const values = numbersOf(line.text, line.number);

    if (values.length < 3) {
      throw new Error(`Shape file, line ${line.number}: a plate needs three vertex numbers.`);
    }

    indices.set(values.slice(-3), i * 3);
    smallest = Math.min(smallest, ...values.slice(-3));
  }

  const base = smallest >= 1 ? 1 : 0; // numbered from 1 unless some plate uses vertex 0

  for (let i = 0; i < indices.length; i++) {
    indices[i] -= base;

    if (indices[i] >= vertexCount) {
      throw new Error(`Shape file: a plate points at vertex ${indices[i] + base}, but there are only ${vertexCount} vertices.`);
    }
  }

  return { positions, indices };
}

/** Size along each axis, centre of the bounding box, and the longest side. */
export function shapeExtent(positions) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];

  for (let i = 0; i < positions.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], positions[i + k]);
      max[k] = Math.max(max[k], positions[i + k]);
    }
  }

  const size = [0, 1, 2].map((k) => max[k] - min[k]);

  return { size, centre: [0, 1, 2].map((k) => (min[k] + max[k]) / 2), longest: Math.max(...size) };
}

/** For the download log: what a shape file holds, after checking it. Throws like parseVertexFacet when it is not a vertex-facet table. */
export function describeShape(text) {
  const { positions, indices } = parseVertexFacet(text);
  const { size } = shapeExtent(positions);

  return `${positions.length / 3} vertices, ${indices.length / 3} plates, ${size.map((x) => x.toFixed(1)).join(' x ')} km`;
}

/**
 * How far each vertex sits below (negative) or above (positive) its surroundings, from -1 to 1: the distance from the centre compared
 * with the average of its neighbours', smoothed over a few passes so that a crater reads as a whole and not as one vertex. It lets a
 * shape with no map be shaded where it is hollow (a crater floor is darker than its rim), which is what a plain mesh lacks.
 * @param {Float32Array} positions
 * @param {Uint32Array} indices
 * @param {{passes?: number, gain?: number}} options `gain`: relief (as a fraction of the radius) that reads as 1
 */
export function reliefOf(positions, indices, { passes = 3, gain = 0.05 } = {}) {
  const count = positions.length / 3;
  const neighbours = Array.from({ length: count }, () => new Set());

  for (let i = 0; i < indices.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      neighbours[indices[i + k]].add(indices[i + ((k + 1) % 3)]);
      neighbours[indices[i + k]].add(indices[i + ((k + 2) % 3)]);
    }
  }

  const radius = new Float32Array(count);

  for (let v = 0; v < count; v++) {
    radius[v] = Math.hypot(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
  }

  let smooth = radius;

  for (let pass = 0; pass < passes * 2; pass++) {
    const next = new Float32Array(count);

    for (let v = 0; v < count; v++) {
      let sum = smooth[v];

      for (const n of neighbours[v]) {
        sum += smooth[n];
      }

      next[v] = sum / (1 + neighbours[v].size);
    }

    smooth = next;
  }

  const mean = radius.reduce((a, b) => a + b, 0) / count;

  return radius.map((r, v) => Math.max(-1, Math.min(1, (r - smooth[v]) / (gain * mean))));
}
