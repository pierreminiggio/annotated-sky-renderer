// Remotion prints one line per rendered frame: thousands of lines. Keeps the log readable (one line every `every` frames).

export function progressFilter(every = 50) {
  let lastShown = -1;

  return (line) => {
    const match = /^Rendered (\d+)\/(\d+)/.exec(line);

    if (!match) {
      return line.trim() !== '';
    }

    const done = Number(match[1]);
    const total = Number(match[2]);

    if (done === lastShown || (done % every !== 0 && done !== total)) {
      return false;
    }

    lastShown = done;

    return true;
  };
}
