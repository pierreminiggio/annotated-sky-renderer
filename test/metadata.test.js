import test from 'node:test';
import assert from 'node:assert/strict';
import { CALL_TO_ACTION, WELCOME, buildMetadata, metadataDocument, timestamp } from '../lib/metadata.js';
import { compile } from '../lib/timeline.js';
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
  assert.ok(data.description.startsWith(`${WELCOME} This stop: the Test Moon.\n\n${CALL_TO_ACTION}\n\nMoon facts, space journey.`));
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
  long.description.note = 'x'.repeat(5000);
  assert.throws(() => buildMetadata(long), /YouTube accepts 5,000/);

  const bracket = episode();
  bracket.title = 'Moon <b>';
  assert.throws(() => buildMetadata(bracket), /must not contain/);
});

test('every description opens the same way: the welcome, this stop, then the call to action, before the keywords', () => {
  const { description } = buildMetadata(episode());
  const blocks = description.split('\n\n');

  assert.equal(blocks[0], `${WELCOME} This stop: the Test Moon.`);
  assert.equal(blocks[1], CALL_TO_ACTION);
  assert.equal(blocks[2], 'Moon facts, space journey.');
  assert.match(WELCOME, /^Welcome to Annotated Sky's exploration mission\./);
  assert.equal(CALL_TO_ACTION, 'Where should we go next? Tell us in the comments!');
});

test('an optional note goes in its own paragraph between the opening and the call to action', () => {
  const e = episode();
  e.description.note = 'The asteroid is a stylised model.';
  const blocks = buildMetadata(e).description.split('\n\n');

  assert.equal(blocks[0], `${WELCOME} This stop: the Test Moon.`);
  assert.equal(blocks[1], 'The asteroid is a stylised model.');
  assert.equal(blocks[2], CALL_TO_ACTION);
});

test('the opening says nothing technical: no data, narrator or tool talk', () => {
  const opening = buildMetadata(episode()).description.split('\n\n').slice(0, 2).join(' ');

  assert.doesNotMatch(opening, /NASA|narrat|render|data|synthes/i);
});

test('without a custom call to action the default sentence is used, whatever the option holds', () => {
  const defaults = buildMetadata(episode()).description;

  assert.equal(buildMetadata(episode(), {}).description, defaults);
  assert.equal(buildMetadata(episode(), { callToAction: undefined }).description, defaults);
  assert.equal(buildMetadata(episode(), { callToAction: '' }).description, defaults);
  assert.equal(buildMetadata(episode(), { callToAction: '   ' }).description, defaults);
});

test('a custom call to action replaces the default sentence, in its place and nowhere else', () => {
  const text = 'Next stop, Mars: https://www.youtube.com/watch?v=abc123&list=PL42';
  const { description } = buildMetadata(episode(), { callToAction: `  ${text}  ` });
  const blocks = description.split('\n\n');

  assert.equal(blocks[0], `${WELCOME} This stop: the Test Moon.`);
  assert.equal(blocks[1], text);
  assert.equal(blocks[2], 'Moon facts, space journey.');
  assert.ok(!description.includes(CALL_TO_ACTION));
  assert.equal(description.replace(text, CALL_TO_ACTION), buildMetadata(episode()).description);
});

test('a custom call to action sits between the note and the keywords too', () => {
  const e = episode();
  e.description.note = 'The asteroid is a stylised model.';
  const blocks = buildMetadata(e, { callToAction: 'Next stop, Mars: https://youtu.be/x' }).description.split('\n\n');

  assert.equal(blocks[1], 'The asteroid is a stylised model.');
  assert.equal(blocks[2], 'Next stop, Mars: https://youtu.be/x');
});

test('a custom call to action is one short line without < or >, and the description still has to fit', () => {
  assert.throws(() => buildMetadata(episode(), { callToAction: 'one\n\ntwo' }), /single line/);
  assert.throws(() => buildMetadata(episode(), { callToAction: 'one\ntwo' }), /single line/);
  assert.throws(() => buildMetadata(episode(), { callToAction: 'x'.repeat(501) }), /500 characters/);
  assert.throws(() => buildMetadata(episode(), { callToAction: 'Next <b>stop</b>' }), /must not contain/);
  assert.doesNotThrow(() => buildMetadata(episode(), { callToAction: 'x'.repeat(500) }));
});

test('the metadata document is what metadata.json holds: slug, duration, then everything else', () => {
  const e = episode();
  const doc = metadataDocument(e, { callToAction: 'Next stop, Mars: https://youtu.be/x' });

  assert.deepEqual(Object.keys(doc).slice(0, 3), ['slug', 'durationSeconds', 'title']);
  assert.equal(doc.slug, e.slug);
  assert.equal(doc.durationSeconds, compile(e).totalSeconds);
  assert.deepEqual({ ...doc, slug: undefined, durationSeconds: undefined }, { ...buildMetadata(e, { callToAction: 'Next stop, Mars: https://youtu.be/x' }), slug: undefined, durationSeconds: undefined });
});

test('a chapter with inChapterList: false is left out of the chapter list and may be shorter than 10 s', async () => {
  const { validateEpisode } = await import('../lib/episode.js');
  const e = episode();
  e.chapters[1].inChapterList = false;
  e.chapters[1].duration = 6;
  assert.deepEqual(validateEpisode(e).errors.filter((m) => /duration/.test(m)), []);
  assert.deepEqual(buildMetadata(e).chapters.map((c) => c.title), ['Far away', 'Low orbit']);

  const shortListed = episode();
  shortListed.chapters[1].duration = 6;
  assert.match(validateEpisode(shortListed).errors.join('\n'), /at least 10 seconds/);
});
