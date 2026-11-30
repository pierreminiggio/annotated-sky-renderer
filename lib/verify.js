// Checks that the assembled video has exactly the frames the timeline says: a missing or extra frame in one segment
// would shift everything after it against the soundtrack (typing sounds out of step with the text).

export function frameCountArgs(file) {
  return ['-v', 'error', '-count_packets', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', file];
}

export function parseFrameCount(output) {
  const n = Number.parseInt(String(output).trim().split(/\s+/)[0], 10);

  if (!Number.isInteger(n) || n < 0) {
    throw new Error(`Cannot read a frame count from "${String(output).trim()}".`);
  }

  return n;
}

/** @returns {string[]} problems (empty when every segment has the expected number of frames) */
export function frameProblems(expected, actual) {
  const problems = [];

  expected.forEach((count, i) => {
    if (actual[i] !== count) {
      problems.push(`segment ${i}: ${actual[i]} frames instead of ${count}`);
    }
  });

  return problems;
}
