// Assets (the Moon textures) are listed in the episode with their source, licence, credit and checksum, and fetched
// on demand: nothing heavy lives in git, and a changed or corrupted download is noticed.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

// Wikimedia Commons (for archive pictures) refuses downloads that do not say who is asking.
export const USER_AGENT = 'annotated-sky-renderer/1.0 (asset download for a space video series)';

export function sha256File(file) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    fs.createReadStream(file)
      .on('data', (chunk) => hash.update(chunk))
      .on('error', reject)
      .on('end', () => resolve(hash.digest('hex')));
  });
}

/**
 * @returns {Promise<{ok: boolean, pinned: boolean, actual: string}>} ok is false only when a pinned checksum differs
 */
export async function verifyAsset(file, expected) {
  const actual = await sha256File(file);
  const pinned = typeof expected === 'string' && expected !== '';

  return { ok: !pinned || actual === expected, pinned, actual };
}

/** What went wrong, with the reason Node hides behind "fetch failed" (a certificate, DNS, a reset connection: `error.cause`). */
export function describeFetchError(error) {
  const cause = error?.cause;
  const reason = cause ? [cause.code, cause.message].filter(Boolean).join(': ') : '';

  return reason ? `${error.message} (${reason})` : String(error?.message);
}

/**
 * Downloads an asset (if it is not already in the cache and valid) and returns the path.
 * @param {{url: string, sha256?: string}} asset
 * @param {string} destination file path
 * @param {{fetchImpl?: typeof fetch, retries?: number, log?: (line: string) => void, sleep?: (ms: number) => Promise<void>}} options
 * Failed attempts are retried after a pause (the server's Retry-After, else 5 s, 15 s, 45 s...): a host that rate-limits
 * (HTTP 429, as nasa.gov does after a few pictures in a row) answers again once asked politely.
 * @throws {Error} on a failed download or a checksum that does not match the pinned one
 */
export async function fetchAsset(
  asset,
  destination,
  { fetchImpl = fetch, retries = 4, log = () => {}, sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) } = {},
) {
  if (fs.existsSync(destination)) {
    const check = await verifyAsset(destination, asset.sha256);

    // a cache restored from an older version of the episode may hold a file from another address under the same name
    const recorded = fs.existsSync(`${destination}.url`) ? fs.readFileSync(`${destination}.url`, 'utf8') : asset.url;

    if (check.ok && recorded === asset.url) {
      log(`cached ${destination}`);
      return { path: destination, sha256: check.actual, pinned: check.pinned };
    }

    fs.unlinkSync(destination);
  }

  fs.mkdirSync(path.dirname(destination), { recursive: true });
  const partial = `${destination}.part`;
  let lastError = null;
  let lastDetail = '';
  let retryAfterMs = 0;
  const failures = [];

  const addresses = [asset.url, ...(asset.fallbackUrls ?? [])];

  for (const address of addresses) {
    for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const response = await fetchImpl(address, { redirect: 'follow', headers: { 'User-Agent': USER_AGENT } });

      if (!response.ok || !response.body) {
        const asked = Number(response.headers?.get?.('retry-after'));
        retryAfterMs = Number.isFinite(asked) && asked > 0 ? Math.min(asked, 120) * 1000 : 0;
        throw new Error(`HTTP ${response.status}`);
      }

      await pipeline(Readable.fromWeb(response.body), fs.createWriteStream(partial));
      const check = await verifyAsset(partial, asset.sha256);

      if (!check.ok) {
        fs.unlinkSync(partial);
        throw new Error(`checksum mismatch: expected ${asset.sha256}, got ${check.actual}`);
      }

      fs.renameSync(partial, destination);
      fs.writeFileSync(`${destination}.url`, asset.url);
      log(`downloaded ${address}`);

      return { path: destination, sha256: check.actual, pinned: check.pinned };
    } catch (error) {
      lastError = error;
      lastDetail = describeFetchError(error);
      fs.rmSync(partial, { force: true });

      if (String(error.message).startsWith('checksum mismatch')) {
        break;
      }

      if (attempt < retries) {
        await sleep(retryAfterMs || 5000 * 3 ** (attempt - 1));
        retryAfterMs = 0;
      }
    }
    }

    failures.push(`${address}: ${lastDetail || lastError?.message}`);

    if (String(lastError?.message).startsWith('checksum mismatch')) {
      break; // the file arrived and is not the pinned one: another address would not make it right
    }
  }

  throw new Error(`Could not fetch ${failures.join('; ')}`);
}
