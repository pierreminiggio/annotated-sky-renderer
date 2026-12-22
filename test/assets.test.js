import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fetchAsset, sha256File, verifyAsset } from '../lib/assets.js';

const sha = (text) => crypto.createHash('sha256').update(text).digest('hex');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'assets-'));

async function server(handler) {
  const instance = http.createServer(handler);
  await new Promise((resolve) => instance.listen(0, '127.0.0.1', resolve));

  return { url: `http://127.0.0.1:${instance.address().port}`, close: () => new Promise((resolve) => instance.close(resolve)) };
}

test('the checksum of a file', async () => {
  const file = path.join(tmp(), 'a.txt');
  fs.writeFileSync(file, 'hello');

  assert.equal(await sha256File(file), sha('hello'));
  assert.deepEqual(await verifyAsset(file, sha('hello')), { ok: true, pinned: true, actual: sha('hello') });
  assert.deepEqual(await verifyAsset(file, sha('other')), { ok: false, pinned: true, actual: sha('hello') });
  assert.deepEqual(await verifyAsset(file, ''), { ok: true, pinned: false, actual: sha('hello') });
});

test('an asset is downloaded, checked and put in place', async () => {
  const s = await server((req, res) => res.end('moon data'));
  const dest = path.join(tmp(), 'sub', 'moon.bin');

  try {
    const result = await fetchAsset({ url: s.url + '/moon', sha256: sha('moon data') }, dest);

    assert.equal(fs.readFileSync(dest, 'utf8'), 'moon data');
    assert.equal(result.sha256, sha('moon data'));
    assert.equal(result.pinned, true);
    assert.equal(fs.existsSync(dest + '.part'), false);
  } finally {
    await s.close();
  }
});

test('an unpinned asset is accepted and its checksum reported so it can be pinned', async () => {
  const s = await server((req, res) => res.end('abc'));

  try {
    const result = await fetchAsset({ url: s.url }, path.join(tmp(), 'x'));

    assert.deepEqual([result.pinned, result.sha256], [false, sha('abc')]);
  } finally {
    await s.close();
  }
});

test('a valid cached file is not downloaded again, a corrupted one is replaced', async () => {
  let hits = 0;
  const s = await server((req, res) => { hits++; res.end('good'); });
  const dest = path.join(tmp(), 'f');

  try {
    fs.writeFileSync(dest, 'good');
    await fetchAsset({ url: s.url, sha256: sha('good') }, dest);
    assert.equal(hits, 0);

    fs.writeFileSync(dest, 'rotten');
    await fetchAsset({ url: s.url, sha256: sha('good') }, dest);
    assert.equal(hits, 1);
    assert.equal(fs.readFileSync(dest, 'utf8'), 'good');
  } finally {
    await s.close();
  }
});

test('a wrong checksum is refused at once and leaves nothing behind', async () => {
  let hits = 0;
  const s = await server((req, res) => { hits++; res.end('tampered'); });
  const dest = path.join(tmp(), 'f');

  try {
    await assert.rejects(fetchAsset({ url: s.url, sha256: sha('expected') }, dest), /checksum mismatch/);
    assert.equal(hits, 1, 'no retry on a checksum mismatch');
    assert.equal(fs.existsSync(dest), false);
    assert.equal(fs.existsSync(dest + '.part'), false);
  } finally {
    await s.close();
  }
});

test('a failing server is retried, then reported', async () => {
  let hits = 0;
  const s = await server((req, res) => { hits++; res.statusCode = hits < 3 ? 503 : 200; res.end('ok now'); });

  try {
    const dest = path.join(tmp(), 'f');
    await fetchAsset({ url: s.url }, dest, { sleep: async () => {} });
    assert.equal(hits, 3);
    assert.equal(fs.readFileSync(dest, 'utf8'), 'ok now');

    hits = -10;
    await assert.rejects(fetchAsset({ url: s.url }, path.join(tmp(), 'g'), { retries: 2, sleep: async () => {} }), /Could not fetch .* HTTP 503/);
  } finally {
    await s.close();
  }
});

test('a download that fails to connect says why (certificate, DNS, reset...), not just "fetch failed"', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'assets-'));
  const refused = () => {
    throw Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error('unable to verify the first certificate'), { code: 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' }) });
  };

  await assert.rejects(
    fetchAsset({ url: 'https://example.org/shape.txt' }, path.join(dir, 'a.tab'), { fetchImpl: refused, retries: 1 }),
    /fetch failed.*UNABLE_TO_VERIFY_LEAF_SIGNATURE.*unable to verify the first certificate/,
  );
});

test('a rate-limited download waits (as long as the server asks) before trying again', async () => {
  let hits = 0;
  const s = await server((req, res) => {
    hits++;

    if (hits === 1) { res.statusCode = 429; res.setHeader('Retry-After', '7'); res.end(); return; }
    if (hits === 2) { res.statusCode = 429; res.end(); return; }

    res.end('finally');
  });

  try {
    const waits = [];
    const dest = path.join(tmp(), 'r');
    await fetchAsset({ url: s.url }, dest, { sleep: async (ms) => { waits.push(ms); } });

    assert.equal(fs.readFileSync(dest, 'utf8'), 'finally');
    assert.equal(waits.length, 2, 'one pause per failed attempt, none after success');
    assert.equal(waits[0], 7000, 'the server\'s Retry-After is honoured');
    assert.ok(waits[1] >= 5000, `without Retry-After the pause is still long enough for a rate limit, got ${waits[1]}`);
  } finally {
    await s.close();
  }
});

test('a cached file is reused when it was downloaded from the same address, or when we do not know where from (an older cache), and fetched again from another', async () => {
  let hits = 0;
  const s = await server((req, res) => { hits++; res.end(`v${hits}`); });

  try {
    const dir = tmp();
    const dest = path.join(dir, 'cached.jpg');
    const url = `${s.url}/one`;
    await fetchAsset({ url }, dest);
    assert.equal(fs.readFileSync(dest, 'utf8'), 'v1');
    await fetchAsset({ url }, dest);
    assert.equal(hits, 1, 'same address: from the cache');

    fs.rmSync(`${dest}.url`);
    await fetchAsset({ url: `${s.url}/two` }, dest);
    assert.equal(hits, 1, 'a cache saved before the address was recorded is trusted (it cannot be told apart)');

    await fetchAsset({ url }, dest); // records nothing new: the file is still the one of the first address
    fs.writeFileSync(`${dest}.url`, `${s.url}/one`);
    await fetchAsset({ url: `${s.url}/two` }, dest);
    assert.equal(hits, 2, 'another address: downloaded again');
    assert.equal(fs.readFileSync(dest, 'utf8'), 'v2');
    assert.equal(fs.readFileSync(`${dest}.url`, 'utf8'), `${s.url}/two`);
  } finally {
    await s.close();
  }
});

test('when the first address fails, the next one in fallbackUrls is tried', async () => {
  const s = await server((req, res) => {
    if (req.url.includes('wrong')) {
      res.statusCode = 404;
      res.end('no');
    } else {
      res.end('shape data');
    }
  });
  const dest = path.join(tmp(), 'shape.tab');
  const log = [];

  try {
    const result = await fetchAsset({ url: s.url + '/wrong', fallbackUrls: [s.url + '/also-wrong', s.url + '/right'] }, dest, { retries: 1, log: (l) => log.push(l) });

    assert.equal(fs.readFileSync(dest, 'utf8'), 'shape data');
    assert.equal(result.sha256, sha('shape data'));
    assert.equal(fs.readFileSync(dest + '.url', 'utf8'), s.url + '/wrong', 'the cache is keyed on the address the episode lists first');
    assert.ok(log.some((l) => l.includes('/right')));
  } finally {
    await s.close();
  }
});

test('with every address failing, the error names them all', async () => {
  const s = await server((req, res) => {
    res.statusCode = 404;
    res.end('no');
  });

  try {
    await assert.rejects(fetchAsset({ url: s.url + '/a', fallbackUrls: [s.url + '/b'] }, path.join(tmp(), 'x'), { retries: 1 }), (error) => error.message.includes('/a') && error.message.includes('/b'));
  } finally {
    await s.close();
  }
});
