import fs from 'node:fs';
import path from 'node:path';

export interface SceneArtJob {
  id: string;
  outputPath: string;
  prompt: string;
  /** Optional local PNG paths (Style Bible, Character Reference Sheets, Location Master, or Frame A for editing) */
  referenceImagePaths?: string[];
  aspectRatio?: '16:9' | '4:3' | '1:1';
  /** Default true: mirrors PNG into public/episodes/<id>/art/scenes/ for Remotion staticFile() */
  mirrorToPublic?: boolean;
}

export interface SceneArtGenerateOptions {
  rootDir: string;
  episodeId: string;
  geminiApiKey?: string;
  model?: string;
  forceRegenerate?: boolean;
}

export interface SceneArtResult {
  id: string;
  outputPath: string;
  publicPath: string;
  mode: 'cached' | 'gemini_generated';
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

function resolveGeminiApiKey(rootDir: string, explicitKey?: string): string | undefined {
  if (explicitKey && explicitKey.trim()) return explicitKey.trim();
  if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()) {
    return process.env.GEMINI_API_KEY.trim();
  }
  const env = loadDotEnv(rootDir);
  if (env.GEMINI_API_KEY && env.GEMINI_API_KEY.trim()) {
    return env.GEMINI_API_KEY.trim();
  }
  return undefined;
}

function guessMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  return 'image/png';
}

/**
 * Mirrors generated episode scene art into `public/episodes/<episodeId>/art/scenes/`
 * so Remotion's staticFile() serves every cached PNG reliably with zero broken paths.
 */
export function syncSceneArtToPublic(rootDir: string, episodeId: string, sourcePngPath: string): string {
  const fileName = path.basename(sourcePngPath);
  const relPublicPath = `episodes/${episodeId}/art/scenes/${fileName}`;
  const destAbs = path.join(rootDir, 'public', ...relPublicPath.split('/'));
  fs.mkdirSync(path.dirname(destAbs), { recursive: true });
  const srcStat = fs.statSync(sourcePngPath);
  const needsCopy =
    !fs.existsSync(destAbs) ||
    fs.statSync(destAbs).size !== srcStat.size ||
    fs.statSync(destAbs).mtimeMs < srcStat.mtimeMs;
  if (needsCopy) {
    fs.copyFileSync(sourcePngPath, destAbs);
  }
  return relPublicPath;
}

/**
 * Generates (or loads cached) style-locked 2.5D scene PNGs via Gemini native image generation
 * using native `fetch` (zero extra SDK dependencies).
 *
 * - Disk-cached: if `job.outputPath` already exists and `forceRegenerate` is false, re-runs are instant.
 * - Conditioned on Style Bible + Character Reference Sheets + Location Master / Frame A via inline_data parts.
 */
export async function generateOrLoadSceneArt(
  jobs: SceneArtJob[],
  opts: SceneArtGenerateOptions
): Promise<SceneArtResult[]> {
  const apiKey = resolveGeminiApiKey(opts.rootDir, opts.geminiApiKey);
  const env = loadDotEnv(opts.rootDir);
  const model = opts.model ?? process.env.GEMINI_IMAGE_MODEL ?? env.GEMINI_IMAGE_MODEL ?? 'gemini-2.5-flash-image';
  const results: SceneArtResult[] = [];

  for (const job of jobs) {
    const absOut = path.isAbsolute(job.outputPath) ? job.outputPath : path.join(opts.rootDir, job.outputPath);
    fs.mkdirSync(path.dirname(absOut), { recursive: true });
    const shouldMirror = job.mirrorToPublic !== false;

    if (!opts.forceRegenerate && fs.existsSync(absOut) && fs.statSync(absOut).size > 2048) {
      const publicPath = shouldMirror ? syncSceneArtToPublic(opts.rootDir, opts.episodeId, absOut) : '';
      results.push({ id: job.id, outputPath: absOut, publicPath, mode: 'cached' });
      continue;
    }

    if (!apiKey) {
      throw new Error(
        `Scene art "${job.id}" not found at ${absOut} and GEMINI_API_KEY is not set in .env. ` +
          `Add GEMINI_API_KEY to .env or generate the cached PNGs via the image-generator subagent.`
      );
    }

    const parts: Array<Record<string, unknown>> = [];
    for (const refPath of job.referenceImagePaths ?? []) {
      const absRef = path.isAbsolute(refPath) ? refPath : path.join(opts.rootDir, refPath);
      if (!fs.existsSync(absRef)) {
        throw new Error(`Missing reference image for scene "${job.id}": ${absRef}`);
      }
      const b64 = fs.readFileSync(absRef).toString('base64');
      parts.push({
        inline_data: {
          mime_type: guessMimeType(absRef),
          data: b64,
        },
      });
    }

    parts.push({
      text: `${job.prompt}\n\nAspect ratio: ${job.aspectRatio ?? '16:9'} widescreen (1920x1080). Strictly NO text, NO letters, NO numbers, NO watermarks anywhere in the image.`,
    });

    const maxAttempts = 3;
    let b64Data: string | undefined;
    let lastErr = '';

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: {
            responseModalities: ['IMAGE'],
            imageConfig: {
              aspectRatio: job.aspectRatio ?? '16:9',
            },
          },
        }),
      });

      if (!response.ok) {
        lastErr = `Model ${model} HTTP ${response.status} (attempt ${attempt}/${maxAttempts}): ${await response.text()}`;
        if ((response.status === 429 || response.status >= 500) && attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 1500 * attempt));
          continue;
        }
        throw new Error(`Gemini image generation failed for "${job.id}": ${lastErr}`);
      }

      const payload = (await response.json()) as {
        candidates?: Array<{
          finishReason?: string;
          content?: {
            parts?: Array<{
              text?: string;
              inlineData?: { mimeType?: string; data?: string };
              inline_data?: { mime_type?: string; data?: string };
            }>;
          };
        }>;
      };

      const cand = payload.candidates?.[0];
      const candidateParts = cand?.content?.parts ?? [];
      const imgPart = candidateParts.find((p) => p.inlineData?.data || p.inline_data?.data);
      b64Data = imgPart?.inlineData?.data ?? imgPart?.inline_data?.data;
      if (b64Data) break;
      const reason = cand?.finishReason ?? 'NO_IMAGE';
      lastErr = `Model ${model} returned no image part (finishReason=${reason}, attempt ${attempt}/${maxAttempts}).`;
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 1200 * attempt));
      }
    }

    if (!b64Data) {
      throw new Error(`Gemini image generation failed for "${job.id}": ${lastErr}`);
    }

    fs.writeFileSync(absOut, Buffer.from(b64Data, 'base64'));
    const publicPath = shouldMirror ? syncSceneArtToPublic(opts.rootDir, opts.episodeId, absOut) : '';
    results.push({ id: job.id, outputPath: absOut, publicPath, mode: 'gemini_generated' });
  }

  return results;
}
