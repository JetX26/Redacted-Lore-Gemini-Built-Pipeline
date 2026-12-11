import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export interface DecodedRgba {
  width: number;
  height: number;
  rgba: Uint8Array;
}

export interface PartMetrics {
  width: number;
  height: number;
  publicPath: string;
  opaquePixels: number;
}

export interface PuppetRigConfig {
  characterId: string;
  sourceSheet: string;
  publicBasePath: string;
  parts: {
    body_armless: PartMetrics;
    head_blank: PartMetrics;
    arm_L: PartMetrics;
    arm_R: PartMetrics;
  };
  /**
   * Calibrated attachment coordinates in body-local pixel space (0..body.width, 0..body.height)
   * and normalized [0..1] pivot coordinates within each part's cropped bounding box.
   */
  anchors: {
    /** Y coordinate of boot soles in body_armless local space */
    bodyFootY: number;
    /** Neck mount point on body_armless where headPivot attaches */
    neck: { x: number; y: number };
    /** Viewer-left shoulder mount point on body_armless */
    shoulderL: { x: number; y: number };
    /** Viewer-right shoulder mount point on body_armless */
    shoulderR: { x: number; y: number };
    /** Normalized pivot [0..1] inside head_blank (chin/neck base) */
    headPivot: { x: number; y: number };
    /** Scale multiplier for head_blank relative to body_armless native pixels */
    headScale: number;
    /** Normalized pivot [0..1] inside arm_L (rounded shoulder cap) */
    armLPivot: { x: number; y: number };
    /** Normalized pivot [0..1] inside arm_R (rounded shoulder cap) */
    armRPivot: { x: number; y: number };
    /** Scale multiplier for arm_L / arm_R relative to body_armless native pixels */
    armScale: number;
    /** Normalized [0..1] face region inside head_blank where FaceKit25D renders eyes/brows/mouth */
    faceBox: { cx: number; cy: number; width: number; height: number };
  };
  metrics: {
    magentaResiduePixels: number;
  };
}

// ---------- Pure Zero-Dependency PNG Decoder & Encoder ----------

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

export function decodePng(filePath: string): DecodedRgba {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 33 || buf[0] !== 137 || buf[1] !== 80 || buf[2] !== 78 || buf[3] !== 71) {
    throw new Error(`Invalid PNG header: ${filePath}`);
  }

  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 6;
  const idatChunks: Buffer[] = [];

  let offset = 8;
  while (offset + 8 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (type === 'IHDR') {
      width = buf.readUInt32BE(dataStart);
      height = buf.readUInt32BE(dataStart + 4);
      bitDepth = buf[dataStart + 8];
      colorType = buf[dataStart + 9];
    } else if (type === 'IDAT') {
      idatChunks.push(buf.subarray(dataStart, dataEnd));
    } else if (type === 'IEND') {
      break;
    }
    offset = dataEnd + 4;
  }

  if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6)) {
    throw new Error(`Unsupported PNG format (bitDepth=${bitDepth}, colorType=${colorType}) in ${filePath}`);
  }

  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const inflated = zlib.inflateSync(Buffer.concat(idatChunks));
  const recon = new Uint8Array(height * stride);

  let inPos = 0;
  for (let y = 0; y < height; y++) {
    const filterType = inflated[inPos++];
    const rowStart = y * stride;
    for (let x = 0; x < stride; x++) {
      const raw = inflated[inPos++];
      const a = x >= bpp ? recon[rowStart + x - bpp] : 0;
      const b = y > 0 ? recon[rowStart - stride + x] : 0;
      const c = y > 0 && x >= bpp ? recon[rowStart - stride + x - bpp] : 0;
      let val = raw;
      if (filterType === 1) val = (raw + a) & 0xff;
      else if (filterType === 2) val = (raw + b) & 0xff;
      else if (filterType === 3) val = (raw + ((a + b) >> 1)) & 0xff;
      else if (filterType === 4) val = (raw + paethPredictor(a, b, c)) & 0xff;
      recon[rowStart + x] = val;
    }
  }

  const rgba = new Uint8Array(width * height * 4);
  if (bpp === 4) {
    rgba.set(recon);
  } else {
    for (let i = 0, j = 0; i < recon.length; i += 3, j += 4) {
      rgba[j] = recon[i];
      rgba[j + 1] = recon[i + 1];
      rgba[j + 2] = recon[i + 2];
      rgba[j + 3] = 255;
    }
  }
  return { width, height, rgba };
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

export function encodePngRgba(width: number, height: number, rgba: Uint8Array): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8-bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    const outRow = y * (stride + 1);
    raw[outRow] = 0; // filter 0 (None)
    const srcStart = y * stride;
    raw.set(rgba.subarray(srcStart, srcStart + stride), outRow + 1);
  }
  const compressed = zlib.deflateSync(raw, { level: 6 });

  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- Chroma Key + Edge Despill + Tight Alpha Crop ----------

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function magentaExcess(r: number, g: number, b: number): number {
  return Math.min(r, b) - g;
}

function extractQuadrant(src: DecodedRgba, x0: number, y0: number, w: number, h: number): DecodedRgba {
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const srcRow = ((y0 + y) * src.width + x0) * 4;
    const dstRow = y * w * 4;
    rgba.set(src.rgba.subarray(srcRow, srcRow + w * 4), dstRow);
  }
  return { width: w, height: h, rgba };
}

/**
 * Removes solid `#FF00FF` chroma background via border-seeded flood fill,
 * applies smooth edge alpha matting + interior-neighbor color bleed (despill),
 * removes stray islands, and tightly crops with clean transparent padding.
 */
function chromaKeyAndCropQuadrant(
  quad: DecodedRgba,
  padPx = 6
): { img: DecodedRgba; opaquePixels: number; magentaResidue: number } {
  const { width: w, height: h, rgba } = quad;
  const n = w * h;

  // 1. Sample 4 corners to measure exact chroma key background RGB
  const sampleOffsets = [
    (2 * w + 2) * 4,
    (2 * w + (w - 3)) * 4,
    ((h - 3) * w + 2) * 4,
    ((h - 3) * w + (w - 3)) * 4,
  ];
  let keyR = 0;
  let keyG = 0;
  let keyB = 0;
  for (const off of sampleOffsets) {
    keyR += rgba[off];
    keyG += rgba[off + 1];
    keyB += rgba[off + 2];
  }
  keyR /= sampleOffsets.length;
  keyG /= sampleOffsets.length;
  keyB /= sampleOffsets.length;

  // 2. Flood-fill exterior magenta background from all 4 quadrant borders
  const isBg = new Uint8Array(n);
  const queue = new Int32Array(n);
  let qHead = 0;
  let qTail = 0;

  const isStrongMagenta = (idx: number): boolean => {
    const o = idx * 4;
    const r = rgba[o];
    const g = rgba[o + 1];
    const b = rgba[o + 2];
    const mag = magentaExcess(r, g, b);
    const dist = Math.hypot(r - keyR, g - keyG, b - keyB);
    return mag >= 112 && dist <= 185;
  };

  const tryEnqueue = (x: number, y: number) => {
    const idx = y * w + x;
    if (!isBg[idx] && isStrongMagenta(idx)) {
      isBg[idx] = 1;
      queue[qTail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    tryEnqueue(x, 0);
    tryEnqueue(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    tryEnqueue(0, y);
    tryEnqueue(w - 1, y);
  }

  while (qHead < qTail) {
    const idx = queue[qHead++];
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) tryEnqueue(x - 1, y);
    if (x + 1 < w) tryEnqueue(x + 1, y);
    if (y > 0) tryEnqueue(x, y - 1);
    if (y + 1 < h) tryEnqueue(x, y + 1);
  }

  // Also check enclosed background holes (e.g. between legs/arms) that are unmistakable pure neon magenta
  for (let i = 0; i < n; i++) {
    if (isBg[i]) continue;
    const o = i * 4;
    const r = rgba[o];
    const g = rgba[o + 1];
    const b = rgba[o + 2];
    const mag = magentaExcess(r, g, b);
    const dist = Math.hypot(r - keyR, g - keyG, b - keyB);
    if (mag >= 175 && dist <= 95) {
      isBg[i] = 1;
    }
  }

  // 3. Compute distance-to-background (up to 4px) to isolate the exact fringe zone
  const bgDist = new Uint8Array(n);
  bgDist.fill(255);
  qHead = 0;
  qTail = 0;
  for (let i = 0; i < n; i++) {
    if (isBg[i]) {
      bgDist[i] = 0;
      queue[qTail++] = i;
    }
  }
  while (qHead < qTail) {
    const idx = queue[qHead++];
    const d = bgDist[idx];
    if (d >= 4) continue;
    const x = idx % w;
    const y = (idx - x) / w;
    const step = (nx: number, ny: number) => {
      const ni = ny * w + nx;
      if (bgDist[ni] > d + 1) {
        bgDist[ni] = d + 1;
        queue[qTail++] = ni;
      }
    };
    if (x > 0) step(x - 1, y);
    if (x + 1 < w) step(x + 1, y);
    if (y > 0) step(x, y - 1);
    if (y + 1 < h) step(x, y + 1);
  }

  // 4. Build initial RGBA with smooth edge alpha ramp
  const out = new Uint8Array(rgba);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    if (isBg[i]) {
      out[o + 3] = 0;
      continue;
    }
    const r = out[o];
    const g = out[o + 1];
    const b = out[o + 2];
    const mag = magentaExcess(r, g, b);
    const d = bgDist[i];

    if (d <= 4 && mag > 16) {
      // Smooth fringe alpha ramp from mag=115 (transparent) down to mag=16 (solid)
      const lin = clamp((115 - mag) / (115 - 16), 0, 1);
      const alpha = Math.round(Math.pow(lin, 1.4) * 255);
      out[o + 3] = alpha < 36 ? 0 : alpha;
    } else {
      out[o + 3] = 255;
    }
  }

  // 5. Interior-Neighbor Despill (Color Bleed) on every fringe/edge pixel -> ZERO magenta halo!
  // A "clean interior" pixel has alpha === 255 and magentaExcess <= 12 and bgDist >= 2.
  const isCleanInterior = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    if (out[o + 3] === 255 && bgDist[i] >= 2 && magentaExcess(out[o], out[o + 1], out[o + 2]) <= 12) {
      isCleanInterior[i] = 1;
    }
  }

  const despilled = new Uint8Array(out);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const o = i * 4;
      const a = out[o + 3];
      if (a === 0) continue;
      const mag = magentaExcess(out[o], out[o + 1], out[o + 2]);
      if (a < 255 || (bgDist[i] <= 4 && mag > 6)) {
        // Search nearest clean interior pixels within radius 1..5
        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let weightSum = 0;
        for (let dy = -5; dy <= 5; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -5; dx <= 5; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= w) continue;
            const ni = ny * w + nx;
            if (!isCleanInterior[ni]) continue;
            const distSq = dx * dx + dy * dy;
            if (distSq === 0 || distSq > 25) continue;
            const wt = 1 / distSq;
            const no = ni * 4;
            sumR += out[no] * wt;
            sumG += out[no + 1] * wt;
            sumB += out[no + 2] * wt;
            weightSum += wt;
          }
        }
        if (weightSum > 0) {
          despilled[o] = Math.round(sumR / weightSum);
          despilled[o + 1] = Math.round(sumG / weightSum);
          despilled[o + 2] = Math.round(sumB / weightSum);
        } else if (mag > 8) {
          const cap = Math.min(255, out[o + 1] + 8);
          despilled[o] = Math.min(out[o], cap);
          despilled[o + 2] = Math.min(out[o + 2], cap);
        }
      }
    }
  }

  // 5b. Subtle 3x3 edge alpha anti-aliasing ONLY on boundary pixels (silky paper-cutout edges)
  const smoothAlpha = new Uint8Array(n);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const origA = despilled[i * 4 + 3];
      if (bgDist[i] >= 3 || (origA === 0 && bgDist[i] === 0)) {
        smoothAlpha[i] = origA;
        continue;
      }
      let sum = origA * 4;
      let wt = 4;
      const add = (nx: number, ny: number, k: number) => {
        if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
          sum += despilled[(ny * w + nx) * 4 + 3] * k;
          wt += k;
        }
      };
      add(x - 1, y, 2);
      add(x + 1, y, 2);
      add(x, y - 1, 2);
      add(x, y + 1, 2);
      add(x - 1, y - 1, 1);
      add(x + 1, y - 1, 1);
      add(x - 1, y + 1, 1);
      add(x + 1, y + 1, 1);
      smoothAlpha[i] = origA === 0 ? 0 : Math.round(sum / wt);
    }
  }
  for (let i = 0; i < n; i++) {
    despilled[i * 4 + 3] = smoothAlpha[i];
  }

  // 6. Keep only significant connected components (discard floating JPEG dust)
  const visited = new Uint8Array(n);
  const components: number[][] = [];
  for (let i = 0; i < n; i++) {
    if (visited[i] || despilled[i * 4 + 3] === 0) continue;
    const comp: number[] = [];
    qHead = 0;
    qTail = 0;
    visited[i] = 1;
    queue[qTail++] = i;
    while (qHead < qTail) {
      const idx = queue[qHead++];
      comp.push(idx);
      const x = idx % w;
      const y = (idx - x) / w;
      const pushN = (nx: number, ny: number) => {
        const ni = ny * w + nx;
        if (!visited[ni] && despilled[ni * 4 + 3] > 0) {
          visited[ni] = 1;
          queue[qTail++] = ni;
        }
      };
      if (x > 0) pushN(x - 1, y);
      if (x + 1 < w) pushN(x + 1, y);
      if (y > 0) pushN(x, y - 1);
      if (y + 1 < h) pushN(x, y + 1);
    }
    components.push(comp);
  }

  let maxSize = 0;
  for (const c of components) {
    if (c.length > maxSize) maxSize = c.length;
  }
  const minKeepSize = Math.max(40, Math.floor(maxSize * 0.02));
  for (const c of components) {
    if (c.length < minKeepSize) {
      for (const idx of c) {
        despilled[idx * 4 + 3] = 0;
      }
    }
  }

  // 7. Tight alpha bounding box + transparent padding
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  let opaquePixels = 0;
  let magentaResidue = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      const a = despilled[o + 3];
      if (a > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        opaquePixels++;
        if (magentaExcess(despilled[o], despilled[o + 1], despilled[o + 2]) > 45) {
          magentaResidue++;
        }
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    throw new Error('Quadrant produced empty alpha mask after chroma keying.');
  }

  const cropW = maxX - minX + 1 + padPx * 2;
  const cropH = maxY - minY + 1 + padPx * 2;
  const cropped = new Uint8Array(cropW * cropH * 4);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const srcO = (y * w + x) * 4;
      const dstO = ((y - minY + padPx) * cropW + (x - minX + padPx)) * 4;
      cropped[dstO] = despilled[srcO];
      cropped[dstO + 1] = despilled[srcO + 1];
      cropped[dstO + 2] = despilled[srcO + 2];
      cropped[dstO + 3] = despilled[srcO + 3];
    }
  }

  return {
    img: { width: cropW, height: cropH, rgba: cropped },
    opaquePixels,
    magentaResidue,
  };
}

/**
 * Measures the horizontal center of opaque pixels in a normalized vertical slice [yFracStart..yFracEnd].
 */
function measureSliceBounds(
  img: DecodedRgba,
  yFracStart: number,
  yFracEnd: number
): { minX: number; maxX: number; centerX: number; centerY: number } {
  const y0 = Math.max(0, Math.floor(img.height * yFracStart));
  const y1 = Math.min(img.height - 1, Math.ceil(img.height * yFracEnd));
  let minX = img.width;
  let maxX = 0;
  let sumX = 0;
  let sumY = 0;
  let count = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = 0; x < img.width; x++) {
      const a = img.rgba[(y * img.width + x) * 4 + 3];
      if (a > 128) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        sumX += x;
        sumY += y;
        count++;
      }
    }
  }
  if (count === 0) {
    return {
      minX: img.width * 0.25,
      maxX: img.width * 0.75,
      centerX: img.width * 0.5,
      centerY: (y0 + y1) * 0.5,
    };
  }
  return { minX, maxX, centerX: sumX / count, centerY: sumY / count };
}

/**
 * Estimates the blank skin face region inside `head_blank.png` (for non-masked human characters)
 * by locating warm peach skin pixels, falling back cleanly for armored/masked characters.
 */
function detectFaceBox(head: DecodedRgba, characterId: string): { cx: number; cy: number; width: number; height: number } {
  if (characterId === 'armored_doom') {
    return { cx: 0.5, cy: 0.52, width: 0.42, height: 0.24 };
  }
  let minX = head.width;
  let maxX = 0;
  let minY = head.height;
  let maxY = 0;
  let count = 0;

  for (let y = Math.floor(head.height * 0.22); y < Math.floor(head.height * 0.96); y++) {
    for (let x = Math.floor(head.width * 0.12); x < Math.floor(head.width * 0.88); x++) {
      const o = (y * head.width + x) * 4;
      const r = head.rgba[o];
      const g = head.rgba[o + 1];
      const b = head.rgba[o + 2];
      const a = head.rgba[o + 3];
      // Warm peach cartoon skin: high R (>200), medium-high G (145..215), medium B (105..185), R > G > B
      if (a > 200 && r >= 200 && g >= 145 && g <= 215 && b >= 100 && b <= 185 && r - g >= 20 && g - b >= 15) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        count++;
      }
    }
  }

  if (count < 200) {
    return { cx: 0.5, cy: 0.58, width: 0.72, height: 0.62 };
  }

  const fw = maxX - minX + 1;
  const fh = maxY - minY + 1;
  return {
    cx: Number((((minX + maxX) * 0.5) / head.width).toFixed(4)),
    cy: Number((((minY + maxY) * 0.5) / head.height).toFixed(4)),
    width: Number((fw / head.width).toFixed(4)),
    height: Number((fh / head.height).toFixed(4)),
  };
}

export interface SlicePartSheetOptions {
  rootDir: string;
  episodeId: string;
  characterId: string;
  sheetPath: string;
}

/**
 * Slices a 2x2 chroma-keyed Exploded Puppet Part Sheet (`#FF00FF`) into:
 * - `body_armless.png`, `head_blank.png`, `arm_L.png`, `arm_R.png`
 * - calibrated `rig.json`
 * Writes to `episodes/<episodeId>/art/puppets/<characterId>/` AND mirrors to `public/`.
 */
export function sliceExplodedPartSheet(opts: SlicePartSheetOptions): PuppetRigConfig {
  const { rootDir, episodeId, characterId, sheetPath } = opts;
  const decoded = decodePng(sheetPath);
  const halfW = Math.floor(decoded.width / 2);
  const halfH = Math.floor(decoded.height / 2);

  const rawBody = extractQuadrant(decoded, 0, 0, halfW, halfH);
  const rawHead = extractQuadrant(decoded, halfW, 0, decoded.width - halfW, halfH);
  const rawArmL = extractQuadrant(decoded, 0, halfH, halfW, decoded.height - halfH);
  const rawArmR = extractQuadrant(decoded, halfW, halfH, decoded.width - halfW, decoded.height - halfH);

  const body = chromaKeyAndCropQuadrant(rawBody, 6);
  const head = chromaKeyAndCropQuadrant(rawHead, 6);
  const armL = chromaKeyAndCropQuadrant(rawArmL, 6);
  const armR = chromaKeyAndCropQuadrant(rawArmR, 6);

  const epOutDir = path.join(rootDir, 'episodes', episodeId, 'art', 'puppets', characterId);
  const pubBase = `episodes/${episodeId}/art/puppets/${characterId}`;
  const pubOutDir = path.join(rootDir, 'public', pubBase);
  fs.mkdirSync(epOutDir, { recursive: true });
  fs.mkdirSync(pubOutDir, { recursive: true });

  const writePart = (name: string, res: { img: DecodedRgba; opaquePixels: number }): PartMetrics => {
    const pngBuf = encodePngRgba(res.img.width, res.img.height, res.img.rgba);
    fs.writeFileSync(path.join(epOutDir, `${name}.png`), pngBuf);
    fs.writeFileSync(path.join(pubOutDir, `${name}.png`), pngBuf);
    return {
      width: res.img.width,
      height: res.img.height,
      publicPath: `${pubBase}/${name}.png`,
      opaquePixels: res.opaquePixels,
    };
  };

  const bodyMeta = writePart('body_armless', body);
  const headMeta = writePart('head_blank', head);
  const armLMeta = writePart('arm_L', armL);
  const armRMeta = writePart('arm_R', armR);

  // Calibrate anatomical rig anchors from measured part geometry
  const shoulderSlice = measureSliceBounds(body.img, 0.14, 0.25);
  const neckSlice = measureSliceBounds(body.img, 0.04, 0.14);
  const armLTop = measureSliceBounds(armL.img, 0.03, 0.16);
  const armRTop = measureSliceBounds(armR.img, 0.03, 0.16);

  const bodyW = body.img.width;
  const bodyH = body.img.height;
  const shoulderSpan = shoulderSlice.maxX - shoulderSlice.minX;

  // Match locked character sheet proportions:
  // - Head width is ~1.06x..1.14x body shoulder width (expressive South-Park/cutout ratio)
  // - Arm length runs cleanly from upper shoulder (~17% bodyH) down to mid-thigh (~76% bodyH)
  const targetHeadWidth =
    characterId === 'victor_child'
      ? shoulderSpan * 1.18
      : characterId === 'armored_doom'
        ? shoulderSpan * 0.92
        : shoulderSpan * 1.06;
  const headScale = Number((targetHeadWidth / head.img.width).toFixed(4));

  const targetArmHeight = bodyH * (characterId === 'victor_child' ? 0.56 : 0.55);
  const avgArmH = (armL.img.height + armR.img.height) * 0.5;
  const armScale = Number((targetArmHeight / avgArmH).toFixed(4));

  const faceBox = detectFaceBox(head.img, characterId);

  const rig: PuppetRigConfig = {
    characterId,
    sourceSheet: path.relative(rootDir, sheetPath).replace(/\\/g, '/'),
    publicBasePath: pubBase,
    parts: {
      body_armless: bodyMeta,
      head_blank: headMeta,
      arm_L: armLMeta,
      arm_R: armRMeta,
    },
    anchors: {
      bodyFootY: bodyH - 6,
      neck: {
        x: Number(neckSlice.centerX.toFixed(1)),
        y: Number((bodyH * 0.095).toFixed(1)),
      },
      shoulderL: {
        x: Number((shoulderSlice.minX + shoulderSpan * 0.12).toFixed(1)),
        y: Number((bodyH * 0.19).toFixed(1)),
      },
      shoulderR: {
        x: Number((shoulderSlice.maxX - shoulderSpan * 0.12).toFixed(1)),
        y: Number((bodyH * 0.19).toFixed(1)),
      },
      headPivot: { x: 0.5, y: 0.92 },
      headScale,
      armLPivot: {
        x: Number((armLTop.centerX / armL.img.width).toFixed(4)),
        y: Number((armLTop.centerY / armL.img.height).toFixed(4)),
      },
      armRPivot: {
        x: Number((armRTop.centerX / armR.img.width).toFixed(4)),
        y: Number((armRTop.centerY / armR.img.height).toFixed(4)),
      },
      armScale,
      faceBox,
    },
    metrics: {
      magentaResiduePixels:
        body.magentaResidue + head.magentaResidue + armL.magentaResidue + armR.magentaResidue,
    },
  };

  const rigJson = JSON.stringify(rig, null, 2);
  fs.writeFileSync(path.join(epOutDir, 'rig.json'), rigJson, 'utf8');
  fs.writeFileSync(path.join(pubOutDir, 'rig.json'), rigJson, 'utf8');

  return rig;
}

/**
 * Slices all `*_parts.png` sheets present in `episodes/<episodeId>/art/part_sheets/`.
 */
export function sliceAllAvailablePartSheets(rootDir: string, episodeId: string): Record<string, PuppetRigConfig> {
  const sheetsDir = path.join(rootDir, 'episodes', episodeId, 'art', 'part_sheets');
  const results: Record<string, PuppetRigConfig> = {};
  if (!fs.existsSync(sheetsDir)) return results;

  for (const file of fs.readdirSync(sheetsDir).sort()) {
    const m = file.match(/^([a-z0-9_]+)_parts\.png$/i);
    if (!m) continue;
    const characterId = m[1];
    const rig = sliceExplodedPartSheet({
      rootDir,
      episodeId,
      characterId,
      sheetPath: path.join(sheetsDir, file),
    });
    results[characterId] = rig;
  }
  return results;
}

/**
 * Loads all already-sliced `rig.json` configs from `episodes/<episodeId>/art/puppets/`.
 */
export function loadAvailablePuppetRigs(rootDir: string, episodeId: string): Record<string, PuppetRigConfig> {
  const puppetsDir = path.join(rootDir, 'episodes', episodeId, 'art', 'puppets');
  const results: Record<string, PuppetRigConfig> = {};
  if (!fs.existsSync(puppetsDir)) return results;

  for (const entry of fs.readdirSync(puppetsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const rigPath = path.join(puppetsDir, entry.name, 'rig.json');
    if (!fs.existsSync(rigPath)) continue;
    results[entry.name] = JSON.parse(fs.readFileSync(rigPath, 'utf8')) as PuppetRigConfig;
  }
  return results;
}

// CLI entrypoint: `npx tsx src/art/partSheetSlicer.ts [episodeId]`
const isCli =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  path.resolve(process.argv[1]).toLowerCase().endsWith(path.join('src', 'art', 'partSheetSlicer.ts').toLowerCase());

if (isCli) {
  const rootDir = process.cwd();
  const episodeId = process.argv[2] ?? 'doom-lore-60s';
  const rigs = sliceAllAvailablePartSheets(rootDir, episodeId);
  const ids = Object.keys(rigs);
  console.log(`[partSheetSlicer] Sliced ${ids.length} puppet part sheet(s) for ${episodeId}:`);
  for (const id of ids) {
    const r = rigs[id];
    console.log(
      `  - ${id}: body=${r.parts.body_armless.width}x${r.parts.body_armless.height}, ` +
        `head=${r.parts.head_blank.width}x${r.parts.head_blank.height} (scale=${r.anchors.headScale}), ` +
        `armL=${r.parts.arm_L.width}x${r.parts.arm_L.height}, armR=${r.parts.arm_R.width}x${r.parts.arm_R.height} (scale=${r.anchors.armScale}), ` +
        `magentaResidue=${r.metrics.magentaResiduePixels}px`
    );
  }
}
