import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import type { EpisodeMusicCueDef } from '../schema/episode';

export const LYRIA_ANTI_VOCAL_GUARD =
  'Strictly instrumental cinematic underscore only, ZERO vocals, ZERO singing, ZERO lyrics, ZERO spoken words, ZERO choir voices, clean ambient background mix suitable under voiceover narration.';

const INTERACTIONS_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';

export interface LyriaTrackResult {
  trackId: string;
  mood: string;
  model: string;
  wavPath: string;
  promptHash: string;
  source: 'cache' | 'generated';
  durationSec: number;
  loopCrossfadeMs: number;
}

export interface GenerateLyriaMusicReport {
  tracksById: Record<string, LyriaTrackResult>;
  generatedCount: number;
  cachedCount: number;
  failedTrackIds: Array<{ trackId: string; error: string }>;
}

function loadDotEnv(rootDir: string): Record<string, string> {
  const envPath = path.join(rootDir, '.env');
  const vars: Record<string, string> = {};
  if (!fs.existsSync(envPath)) return vars;
  for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    vars[key] = val;
  }
  return vars;
}

function sanitizeFileStem(id: string): string {
  return id.toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'cue';
}

export function buildGuardedLyriaPrompt(scenarioPrompt: string): string {
  const trimmed = scenarioPrompt.trim().replace(/\s+/g, ' ');
  if (trimmed.includes('ZERO vocals')) return trimmed;
  return `${trimmed} ${LYRIA_ANTI_VOCAL_GUARD}`;
}

export function hashLyriaCuePrompt(model: string, guardedPrompt: string): string {
  return crypto.createHash('sha256').update(`${model}::${guardedPrompt}`).digest('hex').slice(0, 16);
}

interface ExtractedAudioPayload {
  base64: string;
  mimeType: string;
}

/**
 * Defensively extracts inline base64 audio from Gemini Interactions API (`POST /v1beta/interactions`)
 * responses across `outputs`, `output_audio`, `steps[].content[]`, or nested audio objects.
 */
function extractAudioFromInteractionJson(payload: unknown): ExtractedAudioPayload | null {
  const seen = new Set<unknown>();

  const walk = (node: unknown): ExtractedAudioPayload | null => {
    if (!node || typeof node !== 'object' || seen.has(node)) return null;
    seen.add(node);

    if (Array.isArray(node)) {
      for (const item of node) {
        const hit = walk(item);
        if (hit) return hit;
      }
      return null;
    }

    const obj = node as Record<string, unknown>;
    const mime =
      (typeof obj.mime_type === 'string' && obj.mime_type) ||
      (typeof obj.mimeType === 'string' && obj.mimeType) ||
      '';
    const typeStr = typeof obj.type === 'string' ? obj.type.toLowerCase() : '';

    // Direct Interactions API audio block: { type: 'audio', data: '<b64>', mime_type: 'audio/mp3' }
    if (
      typeof obj.data === 'string' &&
      obj.data.length > 256 &&
      (mime.toLowerCase().startsWith('audio/') || typeStr === 'audio' || typeStr === 'output_audio')
    ) {
      return { base64: obj.data, mimeType: mime || 'audio/mpeg' };
    }

    // Inline data block: { inlineData / inline_data: { mimeType, data } }
    const inline = (obj.inlineData ?? obj.inline_data) as Record<string, unknown> | undefined;
    if (inline && typeof inline === 'object' && typeof inline.data === 'string' && inline.data.length > 256) {
      const iMime =
        (typeof inline.mime_type === 'string' && inline.mime_type) ||
        (typeof inline.mimeType === 'string' && inline.mimeType) ||
        'audio/mpeg';
      if (iMime.toLowerCase().startsWith('audio/')) {
        return { base64: inline.data, mimeType: iMime };
      }
    }

    // Helper key `output_audio` or `audio`
    for (const key of ['output_audio', 'outputs', 'steps', 'content', 'parts', 'audio', 'candidates']) {
      if (key in obj) {
        const hit = walk(obj[key]);
        if (hit) return hit;
      }
    }

    // Fallback: inspect remaining child objects
    for (const val of Object.values(obj)) {
      if (val && typeof val === 'object') {
        const hit = walk(val);
        if (hit) return hit;
      }
    }

    return null;
  };

  return walk(payload);
}

function extensionForMime(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes('wav')) return '.wav';
  if (lower.includes('ogg')) return '.ogg';
  if (lower.includes('flac')) return '.flac';
  if (lower.includes('aac') || lower.includes('mp4') || lower.includes('m4a')) return '.m4a';
  return '.mp3';
}

function probeAudioDurationSec(filePath: string): number {
  const res = spawnSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
    { encoding: 'utf8' }
  );
  const parsed = Number.parseFloat((res.stdout ?? '').trim());
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 30;
}

/**
 * Converts a decoded Lyria 3 audio buffer to normalized 48 kHz stereo 16-bit PCM WAV
 * so every dynamic cue shares a clean, level-matched bed before `-19 dB` stem mixing.
 */
function transcodeTo48kStereoWav(inputPath: string, outputWavPath: string): void {
  fs.mkdirSync(path.dirname(outputWavPath), { recursive: true });
  const res = spawnSync(
    'ffmpeg',
    [
      '-y',
      '-i',
      inputPath,
      '-af',
      'aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,loudnorm=I=-16.0:TP=-1.5:LRA=6.0',
      '-ar',
      '48000',
      '-ac',
      '2',
      '-c:a',
      'pcm_s16le',
      outputWavPath,
    ],
    { encoding: 'utf8', maxBuffer: 25 * 1024 * 1024 }
  );
  if (res.status !== 0) {
    throw new Error(`FFmpeg failed converting Lyria audio to 48 kHz WAV:\n${res.stderr}`);
  }
}

/**
 * Loops a 48 kHz stereo WAV seamlessly via FFmpeg `aloop` + short crossfade when a scene span
 * exceeds the generated clip duration.
 */
export function ensureLoopedCueWav(
  inputWavPath: string,
  targetDurationSec: number,
  outWavPath: string,
  loopCrossfadeMs = 1200
): string {
  const clipDur = probeAudioDurationSec(inputWavPath);
  if (clipDur >= targetDurationSec + 0.15) {
    return inputWavPath;
  }

  fs.mkdirSync(path.dirname(outWavPath), { recursive: true });
  const xfadeSec = Math.min(loopCrossfadeMs / 1000, Math.max(0.15, clipDur * 0.25));
  const effectiveStep = Math.max(1.0, clipDur - xfadeSec);
  const copies = Math.max(2, Math.ceil((targetDurationSec + xfadeSec) / effectiveStep) + 1);

  const inputs: string[] = [];
  for (let i = 0; i < copies; i++) {
    inputs.push('-i', inputWavPath);
  }

  // Chain acrossfade filters so each loop seam is silky-smooth with zero click
  const filters: string[] = [];
  let prev = '[0:a]';
  for (let i = 1; i < copies; i++) {
    const outLabel = i === copies - 1 ? '[looped]' : `[m${i}]`;
    filters.push(`${prev}[${i}:a]acrossfade=d=${xfadeSec.toFixed(3)}:c1=tri:c2=tri${outLabel}`);
    prev = outLabel;
  }
  filters.push(`[looped]atrim=0:${(targetDurationSec + 0.5).toFixed(3)},asetpts=PTS-STARTPTS[final]`);

  const res = spawnSync(
    'ffmpeg',
    [
      '-y',
      ...inputs,
      '-filter_complex',
      filters.join(';'),
      '-map',
      '[final]',
      '-ar',
      '48000',
      '-ac',
      '2',
      '-c:a',
      'pcm_s16le',
      outWavPath,
    ],
    { encoding: 'utf8', maxBuffer: 25 * 1024 * 1024 }
  );
  if (res.status !== 0) {
    // Clean fallback: FFmpeg aloop
    const fb = spawnSync(
      'ffmpeg',
      [
        '-y',
        '-stream_loop',
        String(copies),
        '-i',
        inputWavPath,
        '-t',
        (targetDurationSec + 0.5).toFixed(3),
        '-ar',
        '48000',
        '-ac',
        '2',
        '-c:a',
        'pcm_s16le',
        outWavPath,
      ],
      { encoding: 'utf8', maxBuffer: 25 * 1024 * 1024 }
    );
    if (fb.status !== 0) {
      throw new Error(`FFmpeg loop failed for ${inputWavPath}:\n${fb.stderr}`);
    }
  }
  return outWavPath;
}

export interface GenerateLyriaMusicOptions {
  rootDir: string;
  musicCues: EpisodeMusicCueDef[];
  /** Optional explicit API key override (defaults to GEMINI_API_KEY env/.env) */
  apiKey?: string;
  /** If true, only loads already-cached Lyria WAVs without making network calls */
  cacheOnly?: boolean;
}

/**
 * Dynamic, Scenario-Driven Lyria 3 Music Engine:
 * - Loops over EVERY cue in `episode.musicCues[]` (N cues — zero hardcoded track counts!)
 * - Appends strict anti-vocal guard to every scenarioPrompt
 * - Disk-caches by `(trackId + SHA-256 prompt hash)` under `assets/music/lyria/`
 * - Calls `POST /v1beta/interactions` ONLY for uncached cues
 */
export async function generateDynamicLyriaMusicCues(
  opts: GenerateLyriaMusicOptions
): Promise<GenerateLyriaMusicReport> {
  const dotEnv = loadDotEnv(opts.rootDir);
  const apiKey = opts.apiKey || process.env.GEMINI_API_KEY || dotEnv.GEMINI_API_KEY || '';
  const cacheDir = path.join(opts.rootDir, 'assets', 'music', 'lyria');
  fs.mkdirSync(cacheDir, { recursive: true });

  const tracksById: Record<string, LyriaTrackResult> = {};
  const failedTrackIds: Array<{ trackId: string; error: string }> = [];
  let generatedCount = 0;
  let cachedCount = 0;

  // Deduplicate by trackId while preserving declaration order
  const uniqueCues: EpisodeMusicCueDef[] = [];
  const seenIds = new Set<string>();
  for (const cue of opts.musicCues) {
    if (cue.mood === 'SILENCE' || seenIds.has(cue.trackId)) continue;
    seenIds.add(cue.trackId);
    uniqueCues.push(cue);
  }

  for (const cue of uniqueCues) {
    const model = cue.model ?? 'lyria-3-clip-preview';
    const guardedPrompt = buildGuardedLyriaPrompt(cue.scenarioPrompt);
    const promptHash = hashLyriaCuePrompt(model, guardedPrompt);
    const fileStem = `${sanitizeFileStem(cue.trackId)}_${promptHash}`;
    const cachedWavPath = path.join(cacheDir, `${fileStem}.wav`);
    const metaPath = path.join(cacheDir, `${fileStem}.meta.json`);

    if (fs.existsSync(cachedWavPath) && fs.statSync(cachedWavPath).size > 4096) {
      const durationSec = probeAudioDurationSec(cachedWavPath);
      tracksById[cue.trackId] = {
        trackId: cue.trackId,
        mood: cue.mood,
        model,
        wavPath: cachedWavPath,
        promptHash,
        source: 'cache',
        durationSec,
        loopCrossfadeMs: cue.loopCrossfadeMs ?? 1200,
      };
      cachedCount++;
      console.log(`  [Lyria 3] CACHE HIT  ${cue.trackId} (${durationSec.toFixed(1)}s, $0.00) -> ${path.relative(opts.rootDir, cachedWavPath)}`);
      continue;
    }

    if (opts.cacheOnly) {
      failedTrackIds.push({ trackId: cue.trackId, error: 'cacheOnly=true and no cached WAV exists' });
      continue;
    }

    if (!apiKey) {
      failedTrackIds.push({ trackId: cue.trackId, error: 'GEMINI_API_KEY not configured' });
      continue;
    }

    try {
      console.log(`  [Lyria 3] GENERATING ${cue.trackId} (${model}) via POST /v1beta/interactions...`);
      const response = await fetch(INTERACTIONS_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          model,
          input: guardedPrompt,
          response_modalities: ['audio', 'text'],
        }),
      });

      if (!response.ok) {
        const errBody = await response.text();
        throw new Error(`HTTP ${response.status}: ${errBody.slice(0, 400)}`);
      }

      const json = (await response.json()) as unknown;
      const extracted = extractAudioFromInteractionJson(json);
      if (!extracted) {
        throw new Error(`No inline audio payload found in Interactions API response: ${JSON.stringify(json).slice(0, 400)}`);
      }

      const rawBytes = Buffer.from(extracted.base64, 'base64');
      if (rawBytes.length < 1024) {
        throw new Error(`Decoded audio payload too small (${rawBytes.length} bytes)`);
      }

      const rawExt = extensionForMime(extracted.mimeType);
      const rawTempPath = path.join(cacheDir, `${fileStem}.raw${rawExt}`);
      fs.writeFileSync(rawTempPath, rawBytes);

      transcodeTo48kStereoWav(rawTempPath, cachedWavPath);
      fs.rmSync(rawTempPath, { force: true });

      const durationSec = probeAudioDurationSec(cachedWavPath);
      fs.writeFileSync(
        metaPath,
        JSON.stringify(
          {
            trackId: cue.trackId,
            mood: cue.mood,
            model,
            promptHash,
            guardedPrompt,
            mimeType: extracted.mimeType,
            durationSec,
            generatedAt: new Date().toISOString(),
          },
          null,
          2
        ),
        'utf8'
      );

      tracksById[cue.trackId] = {
        trackId: cue.trackId,
        mood: cue.mood,
        model,
        wavPath: cachedWavPath,
        promptHash,
        source: 'generated',
        durationSec,
        loopCrossfadeMs: cue.loopCrossfadeMs ?? 1200,
      };
      generatedCount++;
      console.log(`  [Lyria 3] GENERATED  ${cue.trackId} (${durationSec.toFixed(1)}s) -> ${path.relative(opts.rootDir, cachedWavPath)}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`  [Lyria 3] FAILED     ${cue.trackId}: ${msg}`);
      failedTrackIds.push({ trackId: cue.trackId, error: msg });
    }
  }

  return {
    tracksById,
    generatedCount,
    cachedCount,
    failedTrackIds,
  };
}
