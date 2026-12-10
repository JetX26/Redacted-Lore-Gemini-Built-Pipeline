import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

/**
 * Generates a crisp, flat-shaded stylized transparent RGBA PNG (`brass_headset.png`)
 * for <Prop25D /> with pixel-clean alpha=0 background silhouette so Three.js `alphaTest`
 * + `customDepthMaterial` casts an accurate headset silhouette shadow on the workbench.
 *
 * Uses 3x3 supersampled SDF vector rasterization -> zero external dependencies, 100% deterministic.
 */

interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

function hex(h: string, a = 1): Rgba {
  const clean = h.replace('#', '');
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
    a,
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function sdBox(px: number, py: number, cx: number, cy: number, hw: number, hh: number, r = 0): number {
  const dx = Math.abs(px - cx) - (hw - r);
  const dy = Math.abs(py - cy) - (hh - r);
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
}

function sdCircle(px: number, py: number, cx: number, cy: number, r: number): number {
  return Math.hypot(px - cx, py - cy) - r;
}

function sdSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number, r: number): number {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = clamp((pax * bax + pay * bay) / Math.max(1e-6, bax * bax + bay * bay), 0, 1);
  return Math.hypot(pax - bax * h, pay - bay * h) - r;
}

function sdRing(px: number, py: number, cx: number, cy: number, radius: number, thickness: number): number {
  return Math.abs(Math.hypot(px - cx, py - cy) - radius) - thickness;
}

function over(dst: Rgba, src: Rgba): Rgba {
  const sa = src.a;
  const da = dst.a;
  const outA = sa + da * (1 - sa);
  if (outA <= 1e-5) return { r: 0, g: 0, b: 0, a: 0 };
  return {
    r: (src.r * sa + dst.r * da * (1 - sa)) / outA,
    g: (src.g * sa + dst.g * da * (1 - sa)) / outA,
    b: (src.b * sa + dst.b * da * (1 - sa)) / outA,
    a: outA,
  };
}

function sampleHeadset(u: number, v: number): Rgba {
  // Normalized coordinates: x in [-1, 1], y in [-1, 1] (+y = up)
  const x = u * 2 - 1;
  const y = 1 - v * 2;
  let col: Rgba = { r: 0, g: 0, b: 0, a: 0 };

  const paint = (dist: number, c: Rgba) => {
    if (dist <= 0) col = over(col, c);
  };

  const cWoodDark = hex('#4B3120');
  const cWoodMid = hex('#6A452C');
  const cBrassDark = hex('#8D6524');
  const cBrassMid = hex('#CFA042');
  const cBrassBright = hex('#F0CD6E');
  const cCopperDark = hex('#8E3E1E');
  const cCopperMid = hex('#C86838');
  const cCopperBright = hex('#EB8E56');
  const cSteel = hex('#48545E');
  const cSteelLight = hex('#71828F');
  const cEmerald = hex('#38D878');
  const cEmeraldCore = hex('#B8FFD6');
  const cWire = hex('#2B2623');

  // 1. Mahogany workbench cradle stand at bottom
  paint(sdBox(x, y, 0, -0.78, 0.44, 0.085, 0.02), cWoodDark);
  paint(sdBox(x, y, 0, -0.75, 0.40, 0.045, 0.015), cWoodMid);
  paint(sdBox(x, y, 0, -0.58, 0.075, 0.17, 0.015), cWoodDark);
  paint(sdBox(x, y, -0.015, -0.58, 0.045, 0.16, 0.01), cWoodMid);
  // Brass neck collar on stand
  paint(sdBox(x, y, 0, -0.43, 0.12, 0.045, 0.015), cBrassDark);
  paint(sdBox(x, y, -0.01, -0.43, 0.095, 0.032, 0.01), cBrassMid);

  // 2. Insulated power cable looping from lower left & right earcups into stand
  paint(sdSegment(x, y, -0.56, -0.18, -0.10, -0.68, 0.028), cWire);
  paint(sdSegment(x, y, 0.56, -0.18, 0.10, -0.68, 0.028), cWire);

  // 3. Top twin Tesla copper coil antenna spires sticking out of brass crown
  for (const side of [-1, 1]) {
    const ax = side * 0.46;
    const bx = side * 0.64;
    paint(sdSegment(x, y, ax, 0.34, bx, 0.72, 0.036), cSteel);
    // Copper helical coil turns wrapped around each spire
    for (let k = 0; k < 5; k++) {
      const t = 0.22 + k * 0.15;
      const cx = ax + (bx - ax) * t;
      const cy = 0.34 + (0.72 - 0.34) * t;
      paint(sdBox(x, y, cx, cy, 0.072, 0.022, 0.01), cCopperDark);
      paint(sdBox(x, y, cx - 0.008, cy + 0.004, 0.062, 0.015, 0.008), cCopperMid);
      paint(sdBox(x, y, cx - 0.018, cy + 0.007, 0.026, 0.007, 0.004), cCopperBright);
    }
    // Glowing brass + emerald capacitor orb at antenna tip
    paint(sdCircle(x, y, bx, 0.75, 0.095), cBrassDark);
    paint(sdCircle(x, y, bx - 0.01, 0.76, 0.078), cBrassMid);
    paint(sdCircle(x, y, bx - 0.025, 0.78, 0.032), cBrassBright);
    paint(sdCircle(x, y, bx, 0.75, 0.044), cEmerald);
    paint(sdCircle(x, y, bx - 0.012, 0.762, 0.018), cEmeraldCore);
  }

  // 4. Primary curved brass headband arch (upper semicircle)
  if (y > -0.16) {
    const archOuter = sdRing(x, y, 0, -0.05, 0.56, 0.088);
    paint(archOuter, cBrassDark);
    const archMid = sdRing(x, y, 0, -0.05, 0.565, 0.064);
    paint(archMid, cBrassMid);
    const archHi = sdRing(x, y, -0.02, -0.02, 0.59, 0.024);
    if (y > 0.15) paint(archHi, cBrassBright);
  }

  // 5. Center forehead brass crown plate + emerald arcane crystal gauge
  paint(sdBox(x, y, 0, 0.50, 0.21, 0.135, 0.035), cBrassDark);
  paint(sdBox(x, y, 0, 0.505, 0.185, 0.112, 0.028), cBrassMid);
  paint(sdBox(x, y, -0.02, 0.535, 0.14, 0.035, 0.015), cBrassBright);
  // Central emerald lens socket
  paint(sdCircle(x, y, 0, 0.50, 0.078), cSteel);
  paint(sdCircle(x, y, 0, 0.50, 0.058), cEmerald);
  paint(sdCircle(x, y, -0.016, 0.516, 0.024), cEmeraldCore);
  // Corner rivets
  for (const rx of [-0.14, 0.14]) {
    for (const ry of [0.43, 0.57]) {
      paint(sdCircle(x, y, rx, ry, 0.018), cBrassDark);
      paint(sdCircle(x, y, rx - 0.004, ry + 0.004, 0.011), cBrassBright);
    }
  }

  // 6. Heavy side earcup copper-coil resonance housings (left & right)
  for (const side of [-1, 1]) {
    const ex = side * 0.56;
    const ey = -0.08;
    // Inner leather/steel cushion pad
    paint(sdBox(x, y, ex - side * 0.08, ey, 0.065, 0.22, 0.035), cSteel);
    paint(sdBox(x, y, ex - side * 0.08, ey, 0.045, 0.19, 0.025), cSteelLight);
    // Main brass drum shell
    paint(sdBox(x, y, ex, ey, 0.125, 0.24, 0.055), cBrassDark);
    paint(sdBox(x, y, ex - 0.01, ey + 0.01, 0.102, 0.21, 0.045), cBrassMid);
    // Wrapped glowing copper coil ribs on exterior side
    for (let r = -2; r <= 2; r++) {
      const ry = ey + r * 0.068;
      paint(sdBox(x, y, ex + side * 0.115, ry, 0.055, 0.024, 0.012), cCopperDark);
      paint(sdBox(x, y, ex + side * 0.115, ry + 0.005, 0.046, 0.016, 0.009), cCopperMid);
      paint(sdBox(x, y, ex + side * 0.105, ry + 0.008, 0.022, 0.007, 0.004), cCopperBright);
    }
    // Center brass knob + emerald pulse dot on earcup
    paint(sdCircle(x, y, ex, ey, 0.068), cBrassDark);
    paint(sdCircle(x, y, ex - 0.006, ey + 0.006, 0.052), cBrassBright);
    paint(sdCircle(x, y, ex, ey, 0.026), cEmerald);
    paint(sdCircle(x, y, ex - 0.006, ey + 0.006, 0.011), cEmeraldCore);
  }

  // 7. Curved brass cheek resonator arc + visor frame spanning front lower crown
  const visor = sdSegment(x, y, -0.45, -0.18, 0.45, -0.18, 0.036);
  paint(visor, cBrassDark);
  paint(sdSegment(x, y, -0.44, -0.172, 0.44, -0.172, 0.022), cBrassMid);
  // Center nose-bridge brass reticle
  paint(sdBox(x, y, 0, -0.18, 0.085, 0.065, 0.02), cBrassDark);
  paint(sdBox(x, y, 0, -0.175, 0.065, 0.045, 0.014), cBrassBright);
  paint(sdCircle(x, y, 0, -0.18, 0.024), cCopperMid);

  return col;
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

export function generateBrassHeadsetPng(outputPaths: string[], size = 512): void {
  const width = size;
  const height = size;
  const raw = Buffer.alloc(height * (1 + width * 4));
  const ss = 3; // 3x3 supersampling for razor-sharp edges

  for (let y = 0; y < height; y++) {
    const rowOffset = y * (1 + width * 4);
    raw[rowOffset] = 0; // PNG filter type 0 (None)
    for (let x = 0; x < width; x++) {
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let aSum = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const u = (x + (sx + 0.5) / ss) / width;
          const v = (y + (sy + 0.5) / ss) / height;
          const c = sampleHeadset(u, v);
          rSum += c.r * c.a;
          gSum += c.g * c.a;
          bSum += c.b * c.a;
          aSum += c.a;
        }
      }
      const samples = ss * ss;
      const alpha = aSum / samples;
      const px = rowOffset + 1 + x * 4;
      if (alpha > 1e-4) {
        raw[px] = Math.round(clamp(rSum / aSum, 0, 255));
        raw[px + 1] = Math.round(clamp(gSum / aSum, 0, 255));
        raw[px + 2] = Math.round(clamp(bSum / aSum, 0, 255));
        raw[px + 3] = Math.round(clamp(alpha * 255, 0, 255));
      } else {
        raw[px] = 0;
        raw[px + 1] = 0;
        raw[px + 2] = 0;
        raw[px + 3] = 0;
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 9 });
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);

  for (const outPath of outputPaths) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, png);
  }
}
