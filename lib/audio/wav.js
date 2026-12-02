// 16-bit 44.1 kHz WAV files (mono, or stereo for the soundtrack stems; stereo samples are interleaved left, right), written block by block so a ten-minute soundtrack never sits in memory.

import fs from 'node:fs';

export const SAMPLE_RATE = 44100;

export function wavHeader(dataBytes, channels = 1) {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataBytes, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2 * channels, 28);
  header.writeUInt16LE(2 * channels, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataBytes, 40);

  return header;
}

export function encodeWav(samples) {
  const data = Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength);

  return Buffer.concat([wavHeader(data.length), data]);
}

export function decodeWav(buffer) {
  if (buffer.length < 44 || buffer.toString('latin1', 0, 4) !== 'RIFF' || buffer.toString('latin1', 36, 40) !== 'data') {
    throw new Error('Not a 16-bit mono WAV made by this project.');
  }

  const bytes = buffer.length - 44 - ((buffer.length - 44) % 2);
  const copy = Buffer.from(buffer.subarray(44, 44 + bytes));

  return new Int16Array(copy.buffer, copy.byteOffset, bytes / 2);
}

export class WavWriter {
  constructor(path, { channels = 1 } = {}) {
    this.channels = channels;
    this.fd = fs.openSync(path, 'w');
    this.bytes = 0;
    fs.writeSync(this.fd, wavHeader(0, channels));
  }

  write(samples) {
    const data = Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength);
    fs.writeSync(this.fd, data);
    this.bytes += data.length;
  }

  close() {
    fs.writeSync(this.fd, wavHeader(this.bytes, this.channels), 0, 44, 0);
    fs.closeSync(this.fd);
  }
}
