import fs from 'node:fs';
import path from 'node:path';

export interface WavData {
  sampleRate: number;
  channels: number;
  samples: Float32Array; // Interleaved [-1, 1]
}

/**
 * Write uncompressed IEEE/PCM 16-bit WAV file (mono or stereo).
 */
export function writeWavPcm16(
  filePath: string,
  samples: Float32Array,
  sampleRate = 48000,
  channels = 1
): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const numSamples = samples.length;
  const bytesPerSample = 2;
  const blockAlign = channels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numSamples * bytesPerSample;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8, 'ascii');
  buffer.write('fmt ', 12, 'ascii');
  buffer.writeUInt32LE(16, 16); // PCM fmt chunk size
  buffer.writeUInt16LE(1, 20); // PCM format = 1
  buffer.writeUInt16LE(channels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(byteRate, 28);
  buffer.writeUInt16LE(blockAlign, 32);
  buffer.writeUInt16LE(16, 34); // bits per sample
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    const int16 = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
    buffer.writeInt16LE(int16, offset);
    offset += 2;
  }

  fs.writeFileSync(filePath, buffer);
}

/**
 * Read uncompressed PCM 16-bit WAV file into Float32Array [-1, 1].
 */
export function readWavPcm16(filePath: string): WavData {
  const buf = fs.readFileSync(filePath);
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error(`Invalid WAV header in ${filePath}`);
  }

  let offset = 12;
  let sampleRate = 48000;
  let channels = 1;
  let bitsPerSample = 16;
  let dataStart = -1;
  let dataSize = 0;

  while (offset + 8 <= buf.length) {
    const chunkId = buf.toString('ascii', offset, offset + 4);
    const chunkSize = buf.readUInt32LE(offset + 4);
    if (chunkId === 'fmt ') {
      const audioFormat = buf.readUInt16LE(offset + 8);
      if (audioFormat !== 1) {
        throw new Error(`Unsupported WAV audioFormat=${audioFormat} in ${filePath} (expected PCM=1)`);
      }
      channels = buf.readUInt16LE(offset + 10);
      sampleRate = buf.readUInt32LE(offset + 12);
      bitsPerSample = buf.readUInt16LE(offset + 22);
      if (bitsPerSample !== 16) {
        throw new Error(`Unsupported bitsPerSample=${bitsPerSample} in ${filePath} (expected 16)`);
      }
    } else if (chunkId === 'data') {
      dataStart = offset + 8;
      dataSize = chunkSize;
      break;
    }
    offset += 8 + chunkSize + (chunkSize % 2);
  }

  if (dataStart < 0) {
    throw new Error(`No data chunk found in WAV file ${filePath}`);
  }

  const totalSamples = Math.floor(dataSize / 2);
  const samples = new Float32Array(totalSamples);
  for (let i = 0; i < totalSamples; i++) {
    samples[i] = buf.readInt16LE(dataStart + i * 2) / 32768;
  }

  return { sampleRate, channels, samples };
}

/**
 * Convert stereo interleaved buffer to mono by averaging channels (if needed).
 */
export function toMono(wav: WavData): Float32Array {
  if (wav.channels === 1) return wav.samples;
  const frames = Math.floor(wav.samples.length / wav.channels);
  const out = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    for (let c = 0; c < wav.channels; c++) {
      sum += wav.samples[i * wav.channels + c];
    }
    out[i] = sum / wav.channels;
  }
  return out;
}
