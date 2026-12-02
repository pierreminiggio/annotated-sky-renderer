import test from 'node:test';
import assert from 'node:assert/strict';
import { clock, cursorOn, formatDistance, logLine, typedLength, typingSeconds, visibleLines } from '../lib/hud.js';

test('text is typed at 34 characters a second from its start', () => {
  assert.equal(typedLength('HELLO', 0.5, 1), 0);
  assert.equal(typedLength('HELLO', 1, 1), 1);
  assert.equal(typedLength('HELLO', 1.1, 1), 4);
  assert.equal(typedLength('HELLO', 5, 1), 5);
  assert.ok(Math.abs(typingSeconds('x'.repeat(34)) - 1) < 1e-9);
});

test('distances are readable', () => {
  assert.equal(formatDistance(384400), '384,400');
  assert.equal(formatDistance(1737.4), '1,737');
  assert.equal(formatDistance(250.2), '250');
  assert.equal(formatDistance(8.43), '8.4');
});

test('only the last lines that have started are shown, the newest still typing', () => {
  const chapter = { lines: [{ at: 0, text: 'AAAA' }, { at: 2, text: 'BBBB', kind: 'fact', source: 'https://x.test' }, { at: 4, text: 'CCCC' }] };

  assert.deepEqual(visibleLines(chapter, 3, { maxLines: 2 }).map((l) => l.text), ['AAAA', 'BBBB']);
  const typing = visibleLines(chapter, 4.02, { maxLines: 2 });
  assert.deepEqual(typing.map((l) => [l.text, l.complete]), [['BBBB', true], ['C', false]]);
  assert.equal(typing[0].kind, 'fact');
  assert.equal(typing[0].source, 'https://x.test');
  assert.deepEqual(visibleLines(chapter, -1), []);
  assert.deepEqual(visibleLines({}, 5), []);
});

test('the cursor blinks twice a second and the clock counts minutes', () => {
  assert.equal(cursorOn(0.1), true);
  assert.equal(cursorOn(0.6), false);
  assert.equal(cursorOn(1.1), true);
  assert.equal(clock(7.9), '00:07');
  assert.equal(clock(125), '02:05');
});

test('the cursor takes its room on the last line whether it is lit or not, so the log box never changes size', () => {
  const done = { text: '> THE LONGEST LINE OF THE BOX', kind: 'fact', complete: true };
  const lit = logLine(done, true, true);
  const dark = logLine(done, true, false);
  assert.equal(lit.text + lit.cursor, dark.text + dark.cursor, 'same characters, so the same width, on or off');
  assert.ok(lit.cursor.length === 1 && dark.cursor.length === 1);
  assert.equal(lit.cursorVisible, true);
  assert.equal(dark.cursorVisible, false, 'it is hidden, not removed');
});

test('a line that is still being typed always shows its cursor; the lines above it never have one', () => {
  const typing = { text: '> TYPING NOW', kind: 'fact', complete: false };
  assert.equal(logLine(typing, true, false).cursorVisible, true);
  assert.equal(logLine(typing, true, true).cursorVisible, true);
  const above = logLine({ text: '> OLD', kind: 'fact', complete: true }, false, true);
  assert.equal(above.cursor, '');
  assert.equal(above.cursorVisible, false);
});
