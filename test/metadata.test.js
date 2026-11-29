import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMetadata, timestamp } from '../lib/metadata.js';
import { episode } from './fixtures.js';

test('timestamps use the format YouTube turns into chapters', () => {
  assert.equal(timestamp(0), '0:00');
  assert.equal(timestamp(75), '1:15');
  assert.equal(timestamp(600), '10:00');
  assert.equal(timestamp(3725), '1:02:05');
});

test('the metadata carries the title, the chapters, the keywords, the sources and the credits', () => {
  const data = buildMetadata(episode());

  assert.equal(data.title, 'Approaching the Test Moon');
  assert.deepEqual(data.chapters, [{ time: '0:00', title: 'Far away' }, { time: '0:20', title: 'Closer' }, { time: '0:40', title: 'Low orbit' }]);
  assert.match(data.description, /^A slow approach\.\n\nMoon facts, space journey\./);
  assert.match(data.description, /Chapters\n0:00 Far away\n0:20 Closer\n0:40 Low orbit/);
  assert.match(data.description, /Sources of the facts\nhttps:\/\/nssdc\.gsfc\.nasa\.gov\/planetary\/factsheet\/moonfact\.html/);
  assert.match(data.description, /Image and data credits\nNASA SVS/);
  assert.match(data.description, /not affiliated with NASA/);
  assert.ok(data.description.endsWith('#moon #space'));
});

test('the first chapter starts at 0:00 (YouTube needs it) and a source is listed once', () => {
  const e = episode();
  e.chapters[1].lines.push({ at: 8, text: '> SAME SOURCE AGAIN', kind: 'fact', source: 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html' });

  const data = buildMetadata(e);

  assert.equal(data.chapters[0].time, '0:00');
  assert.equal(data.description.split('moonfact.html').length - 1, 1);
});

test('tags come from the tags and the hashtags, without duplicates', () => {
  const e = episode();
  e.description.tags = ['moon', 'Space', 'journey'];

  assert.deepEqual(buildMetadata(e).tags, ['moon', 'Space', 'journey']);
});

test('the thumbnail frame defaults to a few seconds into the first chapter and can be chosen', () => {
  assert.equal(buildMetadata(episode()).thumbnailAtSeconds, 10);

  const e = episode();
  e.thumbnailAtSeconds = 33;
  assert.equal(buildMetadata(e).thumbnailAtSeconds, 33);
});

test('a description YouTube would refuse is an error, and so are angle brackets', () => {
  const long = episode();
  long.description.intro = 'x'.repeat(5000);
  assert.throws(() => buildMetadata(long), /YouTube accepts 5,000/);

  const bracket = episode();
  bracket.title = 'Moon <b>';
  assert.throws(() => buildMetadata(bracket), /must not contain/);
});
