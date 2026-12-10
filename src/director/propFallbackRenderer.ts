import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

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

function sdTriangle(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number
): number {
  const d0 = sdSegment(px, py, ax, ay, bx, by, 0);
  const d1 = sdSegment(px, py, bx, by, cx, cy, 0);
  const d2 = sdSegment(px, py, cx, cy, ax, ay, 0);
  const dist = Math.min(d0, d1, d2);

  const cross = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) =>
    (x1 - x3) * (y2 - y3) - (x2 - x3) * (y1 - y3);
  const b1 = cross(px, py, ax, ay, bx, by);
  const b2 = cross(px, py, bx, by, cx, cy);
  const b3 = cross(px, py, cx, cy, ax, ay);
  const hasNeg = b1 < 0 || b2 < 0 || b3 < 0;
  const hasPos = b1 > 0 || b2 > 0 || b3 > 0;
  const inside = !(hasNeg && hasPos);
  return inside ? -dist : dist;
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

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

type PropSampler = (x: number, y: number, outlinePad: number) => Rgba;

const sampleBrassCompass: PropSampler = (x, y, pad) => {
  let col: Rgba = { r: 0, g: 0, b: 0, a: 0 };
  const paint = (d: number, c: Rgba) => {
    if (d <= 0) col = over(col, c);
  };
  const ink = hex('#241A10');
  const brassDark = hex('#8C6322');
  const brassMid = hex('#D6A643');
  const brassHi = hex('#F8DC88');
  const cream = hex('#FBF2DA');
  const red = hex('#D63834');
  const navy = hex('#294568');

  // Top hanging ring + stem
  paint(sdRing(x, y, 0, 0.72, 0.14, 0.045 + pad), ink);
  paint(sdRing(x, y, 0, 0.72, 0.14, 0.03), brassMid);
  paint(sdBox(x, y, 0, 0.56, 0.09, 0.1, 0.02) - pad, ink);
  paint(sdBox(x, y, 0, 0.56, 0.065, 0.08, 0.015), brassDark);

  // Outer brass compass body
  paint(sdCircle(x, y, 0, -0.05, 0.62 + pad), ink);
  paint(sdCircle(x, y, 0, -0.05, 0.59), brassDark);
  paint(sdCircle(x, y, -0.01, -0.04, 0.54), brassMid);
  paint(sdRing(x, y, -0.03, 0.02, 0.49, 0.035), brassHi);

  // Cream compass dial
  paint(sdCircle(x, y, 0, -0.05, 0.45), cream);
  paint(sdRing(x, y, 0, -0.05, 0.41, 0.012), brassDark);

  // Cardinal tick marks
  paint(sdBox(x, y, 0, 0.31, 0.025, 0.075, 0.005), ink);
  paint(sdBox(x, y, 0, -0.41, 0.025, 0.075, 0.005), ink);
  paint(sdBox(x, y, 0.36, -0.05, 0.075, 0.025, 0.005), ink);
  paint(sdBox(x, y, -0.36, -0.05, 0.075, 0.025, 0.005), ink);

  // Diagonal compass star needle (Crimson North + Navy South)
  paint(sdTriangle(x, y, 0.24, 0.21, -0.06, -0.01, 0.04, -0.11), red);
  paint(sdTriangle(x, y, -0.24, -0.31, -0.06, -0.01, 0.04, -0.11), navy);
  // Center brass rivet
  paint(sdCircle(x, y, 0, -0.05, 0.075), brassDark);
  paint(sdCircle(x, y, -0.01, -0.04, 0.045), brassHi);
  return col;
};

const sampleCrimsonLedger: PropSampler = (x, y, pad) => {
  let col: Rgba = { r: 0, g: 0, b: 0, a: 0 };
  const paint = (d: number, c: Rgba) => {
    if (d <= 0) col = over(col, c);
  };
  const ink = hex('#241215');
  const crimsonDark = hex('#6E1922');
  const crimsonMid = hex('#A82834');
  const crimsonHi = hex('#C93E4A');
  const pages = hex('#F3E6C8');
  const pageShadow = hex('#D6C39E');
  const gold = hex('#E5B84B');
  const goldDark = hex('#9E7422');

  // Slight isometric book tilt
  const rx = x * 0.98 + y * 0.08;
  const ry = -x * 0.08 + y * 0.98;

  // Thick hardcover silhouette
  paint(sdBox(rx, ry, 0, 0.02, 0.56 + pad, 0.68 + pad, 0.06), ink);
  // Cream page stack peeking on right & bottom edges
  paint(sdBox(rx, ry, 0.05, -0.03, 0.51, 0.62, 0.04), pageShadow);
  paint(sdBox(rx, ry, 0.03, -0.01, 0.5, 0.61, 0.04), pages);
  // Crimson leather front cover
  paint(sdBox(rx, ry, -0.03, 0.04, 0.5, 0.62, 0.05), crimsonDark);
  paint(sdBox(rx, ry, -0.01, 0.05, 0.46, 0.58, 0.04), crimsonMid);
  // Spine ribs on left
  paint(sdBox(rx, ry, -0.44, 0.04, 0.07, 0.61, 0.03), crimsonDark);
  for (const sy of [-0.36, -0.12, 0.14, 0.38]) {
    paint(sdBox(rx, ry, -0.44, sy, 0.08, 0.025, 0.01), gold);
  }
  // Ornate gold border & brass corner brackets
  paint(sdBox(rx, ry, 0.02, 0.05, 0.34, 0.45, 0.02), goldDark);
  paint(sdBox(rx, ry, 0.02, 0.05, 0.31, 0.42, 0.02), crimsonMid);
  paint(sdBox(rx, ry, 0.02, 0.18, 0.24, 0.08, 0.02), crimsonHi);
  // Center cipher emblem & brass clasp strap on right
  paint(sdCircle(rx, ry, 0.02, 0.05, 0.16), goldDark);
  paint(sdCircle(rx, ry, 0.02, 0.05, 0.13), gold);
  paint(sdCircle(rx, ry, 0.02, 0.05, 0.06), crimsonDark);
  paint(sdBox(rx, ry, 0.48, 0.04, 0.09, 0.1, 0.02), goldDark);
  paint(sdBox(rx, ry, 0.48, 0.04, 0.065, 0.075, 0.015), gold);
  // Crimson silk bookmark ribbon poking below
  paint(sdBox(rx, ry, 0.14, -0.68, 0.055, 0.14, 0.01), crimsonMid);
  return col;
};

const sampleSilverKey: PropSampler = (x, y, pad) => {
  let col: Rgba = { r: 0, g: 0, b: 0, a: 0 };
  const paint = (d: number, c: Rgba) => {
    if (d <= 0) col = over(col, c);
  };
  // Diagonal hero presentation (~-28 deg)
  const cos = Math.cos(0.45);
  const sin = Math.sin(0.45);
  const rx = x * cos - y * sin;
  const ry = x * sin + y * cos;

  const ink = hex('#1C232E');
  const silverDark = hex('#6D7C8F');
  const silverMid = hex('#B8C6D8');
  const silverHi = hex('#EEF5FF');

  // Ornate bow ring on left
  paint(sdRing(rx, ry, -0.45, 0, 0.25, 0.085 + pad), ink);
  paint(sdRing(rx, ry, -0.45, 0, 0.25, 0.065), silverDark);
  paint(sdRing(rx, ry, -0.45, 0.01, 0.25, 0.04), silverMid);
  paint(sdCircle(rx, ry, -0.58, 0.14, 0.045), silverHi);

  // Main key shaft
  paint(sdBox(rx, ry, 0.18, 0, 0.46 + pad, 0.075 + pad, 0.03), ink);
  paint(sdBox(rx, ry, 0.18, 0, 0.44, 0.055, 0.025), silverDark);
  paint(sdBox(rx, ry, 0.18, 0.012, 0.42, 0.026, 0.015), silverHi);

  // Collar rings
  paint(sdBox(rx, ry, -0.14, 0, 0.045, 0.12, 0.015), silverDark);
  paint(sdBox(rx, ry, -0.14, 0, 0.025, 0.105, 0.01), silverHi);

  // Notched ward teeth on right end
  paint(sdBox(rx, ry, 0.46, -0.14, 0.15 + pad, 0.14 + pad, 0.02), ink);
  paint(sdBox(rx, ry, 0.46, -0.14, 0.13, 0.12, 0.015), silverMid);
  // Notch cutouts
  if (sdBox(rx, ry, 0.46, -0.2, 0.04, 0.07, 0.005) <= 0) {
    col = { r: 0, g: 0, b: 0, a: 0 };
  }
  paint(sdBox(rx, ry, 0.38, -0.12, 0.03, 0.09, 0.01), silverHi);
  paint(sdBox(rx, ry, 0.54, -0.12, 0.03, 0.09, 0.01), silverHi);
  return col;
};

const sampleSmokeCanister: PropSampler = (x, y, pad) => {
  let col: Rgba = { r: 0, g: 0, b: 0, a: 0 };
  const paint = (d: number, c: Rgba) => {
    if (d <= 0) col = over(col, c);
  };
  const ink = hex('#1B2026');
  const steelDark = hex('#434E59');
  const steelMid = hex('#6B7A88');
  const steelHi = hex('#9BAAB8');
  const dangerRed = hex('#D63B35');
  const dangerYellow = hex('#EFC442');
  const brass = hex('#D6A643');

  // Top pin ring + lever cap
  paint(sdRing(x, y, 0.22, 0.58, 0.11, 0.03 + pad), ink);
  paint(sdRing(x, y, 0.22, 0.58, 0.11, 0.02), brass);
  paint(sdBox(x, y, 0, 0.56, 0.18 + pad, 0.12 + pad, 0.03), ink);
  paint(sdBox(x, y, 0, 0.56, 0.15, 0.1, 0.025), steelDark);
  paint(sdBox(x, y, -0.04, 0.58, 0.06, 0.06, 0.015), steelHi);

  // Main steel canister body
  paint(sdBox(x, y, 0, -0.08, 0.34 + pad, 0.58 + pad, 0.09), ink);
  paint(sdBox(x, y, 0, -0.08, 0.31, 0.55, 0.08), steelDark);
  paint(sdBox(x, y, -0.03, -0.08, 0.24, 0.52, 0.06), steelMid);
  paint(sdBox(x, y, -0.14, -0.08, 0.06, 0.46, 0.03), steelHi);

  // Hazard bands (yellow + crimson)
  paint(sdBox(x, y, 0, 0.16, 0.3, 0.08, 0.01), dangerYellow);
  paint(sdBox(x, y, 0, 0.01, 0.3, 0.08, 0.01), dangerRed);
  // Ribbed venting ports
  for (const vy of [-0.26, -0.38]) {
    paint(sdBox(x, y, 0, vy, 0.22, 0.03, 0.012), ink);
  }
  return col;
};

const sampleStormLantern: PropSampler = (x, y, pad) => {
  let col: Rgba = { r: 0, g: 0, b: 0, a: 0 };
  const paint = (d: number, c: Rgba) => {
    if (d <= 0) col = over(col, c);
  };
  const ink = hex('#211912');
  const iron = hex('#343B45');
  const brassDark = hex('#8B6120');
  const brassMid = hex('#D6A23E');
  const brassHi = hex('#F7D77C');
  const glassGlow = hex('#FFE38A');
  const flameOuter = hex('#FF9F38');
  const flameCore = hex('#FFFCE0');

  // Wire carrying handle arch at top
  if (y > 0.32) {
    paint(sdRing(x, y, 0, 0.42, 0.34, 0.035 + pad), ink);
    paint(sdRing(x, y, 0, 0.42, 0.34, 0.022), iron);
  }
  // Base oil reservoir
  paint(sdBox(x, y, 0, -0.58, 0.42 + pad, 0.18 + pad, 0.06), ink);
  paint(sdBox(x, y, 0, -0.58, 0.39, 0.15, 0.05), brassDark);
  paint(sdBox(x, y, -0.04, -0.56, 0.3, 0.11, 0.04), brassMid);
  paint(sdBox(x, y, -0.14, -0.55, 0.1, 0.06, 0.02), brassHi);

  // Glowing glass chamber
  paint(sdBox(x, y, 0, -0.06, 0.31 + pad, 0.36 + pad, 0.12), ink);
  paint(sdBox(x, y, 0, -0.06, 0.28, 0.33, 0.11), glassGlow);
  // Warm inner lantern flame teardrop
  paint(sdCircle(x, y, 0, -0.12, 0.15), flameOuter);
  paint(sdTriangle(x, y, 0, 0.16, -0.13, -0.1, 0.13, -0.1), flameOuter);
  paint(sdCircle(x, y, 0, -0.11, 0.095), flameCore);
  paint(sdTriangle(x, y, 0, 0.08, -0.075, -0.1, 0.075, -0.1), flameCore);

  // Protective side guard bars
  paint(sdSegment(x, y, -0.34, -0.44, -0.34, 0.32, 0.028), iron);
  paint(sdSegment(x, y, 0.34, -0.44, 0.34, 0.32, 0.028), iron);
  paint(sdSegment(x, y, 0, -0.42, 0, 0.3, 0.016), iron);

  // Chimney hood cap
  paint(sdBox(x, y, 0, 0.34, 0.38 + pad, 0.1 + pad, 0.04), ink);
  paint(sdBox(x, y, 0, 0.34, 0.35, 0.08, 0.03), brassDark);
  paint(sdBox(x, y, 0, 0.48, 0.2 + pad, 0.1 + pad, 0.04), ink);
  paint(sdBox(x, y, 0, 0.48, 0.17, 0.08, 0.03), brassMid);
  return col;
};

const sampleIronChest: PropSampler = (x, y, pad) => {
  let col: Rgba = { r: 0, g: 0, b: 0, a: 0 };
  const paint = (d: number, c: Rgba) => {
    if (d <= 0) col = over(col, c);
  };
  const ink = hex('#161A20');
  const ironDark = hex('#343D48');
  const ironMid = hex('#4F5B69');
  const ironHi = hex('#768596');
  const wood = hex('#523928');
  const brassDark = hex('#8B6322');
  const brassMid = hex('#DCAD45');
  const brassHi = hex('#F8DB85');

  // Main chest base & domed lid
  paint(sdBox(x, y, 0, -0.18, 0.7 + pad, 0.42 + pad, 0.06), ink);
  paint(sdBox(x, y, 0, 0.22, 0.68 + pad, 0.24 + pad, 0.14), ink);

  // Dark weathered plank/iron panels
  paint(sdBox(x, y, 0, -0.18, 0.66, 0.38, 0.04), wood);
  paint(sdBox(x, y, 0, 0.22, 0.64, 0.2, 0.11), ironMid);
  paint(sdBox(x, y, 0, 0.28, 0.56, 0.08, 0.05), ironHi);

  // Heavy riveted iron vertical straps
  for (const sx of [-0.54, -0.22, 0.22, 0.54]) {
    paint(sdBox(x, y, sx, -0.02, 0.075, 0.56, 0.02), ironDark);
    paint(sdBox(x, y, sx - 0.01, 0.0, 0.04, 0.52, 0.01), ironMid);
    for (const ry of [-0.42, -0.14, 0.2, 0.34]) {
      paint(sdCircle(x, y, sx, ry, 0.024), ironHi);
    }
  }
  // Horizontal seam rim
  paint(sdBox(x, y, 0, 0.06, 0.69, 0.055, 0.015), ironDark);
  // Central brass lock plate & keyhole
  paint(sdBox(x, y, 0, 0.02, 0.15, 0.18, 0.03), brassDark);
  paint(sdBox(x, y, 0, 0.03, 0.12, 0.15, 0.025), brassMid);
  paint(sdBox(x, y, -0.03, 0.08, 0.05, 0.05, 0.01), brassHi);
  paint(sdCircle(x, y, 0, 0.03, 0.038), ink);
  paint(sdBox(x, y, 0, -0.03, 0.02, 0.05, 0.005), ink);
  return col;
};

const sampleScrollMap: PropSampler = (x, y, pad) => {
  let col: Rgba = { r: 0, g: 0, b: 0, a: 0 };
  const paint = (d: number, c: Rgba) => {
    if (d <= 0) col = over(col, c);
  };
  const ink = hex('#291F16');
  const paper = hex('#F5E6C4');
  const paperShade = hex('#DBC598');
  const red = hex('#C93632');
  const wood = hex('#6B462B');

  paint(sdBox(x, y, 0, 0, 0.66 + pad, 0.5 + pad, 0.04), ink);
  paint(sdBox(x, y, 0, 0, 0.62, 0.46, 0.03), paper);
  paint(sdBox(x, y, -0.58, 0, 0.1, 0.56, 0.05), wood);
  paint(sdBox(x, y, 0.58, 0, 0.1, 0.56, 0.05), wood);
  paint(sdBox(x, y, 0, -0.34, 0.52, 0.08, 0.02), paperShade);
  // Red X mark & route
  paint(sdSegment(x, y, -0.32, -0.14, 0.16, 0.12, 0.022), red);
  paint(sdSegment(x, y, 0.12, 0.22, 0.34, 0.0, 0.032), red);
  paint(sdSegment(x, y, 0.12, 0.0, 0.34, 0.22, 0.032), red);
  return col;
};

function makeGenericArtifactSampler(propId: string): PropSampler {
  const h = hashString(propId);
  const palettes = [
    ['#3D5A80', '#98C1D9', '#E0FBFC'],
    ['#8C2F39', '#D66853', '#F5D5C6'],
    ['#2D6A4F', '#52B788', '#D8F3DC'],
    ['#8B6220', '#D9A744', '#FFF0B8'],
    ['#4E3D75', '#8C72C4', '#E5DCFF'],
  ];
  const [darkHex, midHex, hiHex] = palettes[h % palettes.length];
  const ink = hex('#1A1E24');
  const dark = hex(darkHex);
  const mid = hex(midHex);
  const hi = hex(hiHex);
  const shapeMode = h % 3;

  return (x, y, pad) => {
    let col: Rgba = { r: 0, g: 0, b: 0, a: 0 };
    const paint = (d: number, c: Rgba) => {
      if (d <= 0) col = over(col, c);
    };
    if (shapeMode === 0) {
      // Emblematic medallion / badge
      paint(sdCircle(x, y, 0, 0, 0.58 + pad), ink);
      paint(sdCircle(x, y, 0, 0, 0.54), dark);
      paint(sdCircle(x, y, -0.02, 0.02, 0.44), mid);
      paint(sdRing(x, y, 0, 0, 0.34, 0.03), hi);
      paint(sdBox(x, y, 0, 0, 0.16, 0.16, 0.03), hi);
    } else if (shapeMode === 1) {
      // Field satchel / case
      paint(sdBox(x, y, 0, -0.06, 0.62 + pad, 0.44 + pad, 0.07), ink);
      paint(sdRing(x, y, 0, 0.36, 0.18, 0.04), ink);
      paint(sdBox(x, y, 0, -0.06, 0.58, 0.4, 0.06), dark);
      paint(sdBox(x, y, 0, 0.08, 0.54, 0.18, 0.04), mid);
      paint(sdBox(x, y, 0, -0.06, 0.12, 0.1, 0.02), hi);
    } else {
      // Crystalline / brass device
      paint(sdBox(x, y, 0, 0, 0.42 + pad, 0.56 + pad, 0.1), ink);
      paint(sdBox(x, y, 0, 0, 0.38, 0.52, 0.08), dark);
      paint(sdCircle(x, y, 0, 0.06, 0.22), mid);
      paint(sdCircle(x, y, -0.04, 0.1, 0.1), hi);
    }
    return col;
  };
}

const sampleIronThrone: PropSampler = (x, y, pad) => {
  let col: Rgba = { r: 0, g: 0, b: 0, a: 0 };
  const paint = (d: number, c: Rgba) => {
    if (d <= 0) col = over(col, c);
  };
  const ink = hex('#10141A');
  const steelDark = hex('#333E4A');
  const steelMid = hex('#566575');
  const steelHi = hex('#8B9DB0');
  const crimson = hex('#8E2430');
  const crimsonHi = hex('#B83442');
  const gold = hex('#D8A842');

  // Jagged gothic iron spires along the tall backrest
  for (const [sx, sh] of [
    [-0.44, 0.72],
    [-0.22, 0.84],
    [0, 0.94],
    [0.22, 0.84],
    [0.44, 0.72],
  ]) {
    paint(sdTriangle(x, y, sx, sh + pad, sx - 0.12 - pad, 0.2, sx + 0.12 + pad, 0.2), ink);
    paint(sdTriangle(x, y, sx, sh, sx - 0.095, 0.22, sx + 0.095, 0.22), steelMid);
    paint(sdTriangle(x, y, sx - 0.02, sh - 0.06, sx - 0.07, 0.25, sx, 0.25), steelHi);
  }
  // Tall slab throne back
  paint(sdBox(x, y, 0, 0.12, 0.52 + pad, 0.58 + pad, 0.06), ink);
  paint(sdBox(x, y, 0, 0.12, 0.48, 0.54, 0.05), steelDark);
  paint(sdBox(x, y, 0, 0.16, 0.36, 0.44, 0.04), crimson);
  paint(sdBox(x, y, 0, 0.2, 0.26, 0.34, 0.03), crimsonHi);
  // Gold Latverian crest diamond on backrest
  paint(sdTriangle(x, y, 0, 0.44, -0.1, 0.3, 0.1, 0.3), gold);
  paint(sdTriangle(x, y, 0, 0.16, -0.1, 0.3, 0.1, 0.3), gold);
  // Wide iron seat & stepped plinth base
  paint(sdBox(x, y, 0, -0.44, 0.74 + pad, 0.32 + pad, 0.05), ink);
  paint(sdBox(x, y, 0, -0.44, 0.7, 0.28, 0.04), steelDark);
  paint(sdBox(x, y, 0, -0.34, 0.56, 0.1, 0.03), crimson);
  paint(sdBox(x, y, 0, -0.66, 0.78 + pad, 0.12 + pad, 0.03), ink);
  paint(sdBox(x, y, 0, -0.66, 0.74, 0.09, 0.02), steelMid);
  // Heavy riveted armrests
  for (const ax of [-0.6, 0.6]) {
    paint(sdBox(x, y, ax, -0.18, 0.14 + pad, 0.36 + pad, 0.04), ink);
    paint(sdBox(x, y, ax, -0.18, 0.11, 0.33, 0.03), steelMid);
    paint(sdBox(x, y, ax, 0.02, 0.15, 0.06, 0.02), steelHi);
  }
  return col;
};

const sampleIronRobots: PropSampler = (x, y, pad) => {
  let col: Rgba = { r: 0, g: 0, b: 0, a: 0 };
  const paint = (d: number, c: Rgba) => {
    if (d <= 0) col = over(col, c);
  };
  const ink = hex('#121820');
  const steelDark = hex('#455362');
  const steelMid = hex('#7B8D9E');
  const steelHi = hex('#B9C9D8');
  const green = hex('#246B43');
  const eyeGlow = hex('#48FF96');

  const drawBot = (cx: number, cy: number, s: number) => {
    const lx = (x - cx) / s;
    const ly = (y - cy) / s;
    // Hooded cloak & steel shoulders
    paint(sdBox(lx, ly, 0, -0.22, 0.34 + pad, 0.42 + pad, 0.08), ink);
    paint(sdBox(lx, ly, 0, -0.22, 0.3, 0.38, 0.06), steelDark);
    paint(sdBox(lx, ly, 0, -0.2, 0.16, 0.36, 0.04), green);
    paint(sdBox(lx, ly, -0.18, -0.02, 0.11, 0.12, 0.04), steelMid);
    paint(sdBox(lx, ly, 0.18, -0.02, 0.11, 0.12, 0.04), steelMid);
    // Steel robot helmet + glowing emerald eyes
    paint(sdCircle(lx, ly, 0, 0.34, 0.25 + pad), ink);
    paint(sdCircle(lx, ly, 0, 0.34, 0.22), green);
    paint(sdBox(lx, ly, 0, 0.32, 0.16, 0.18, 0.06), steelMid);
    paint(sdBox(lx, ly, -0.04, 0.34, 0.05, 0.14, 0.03), steelHi);
    paint(sdBox(lx, ly, -0.065, 0.36, 0.045, 0.022, 0.008), eyeGlow);
    paint(sdBox(lx, ly, 0.065, 0.36, 0.045, 0.022, 0.008), eyeGlow);
    paint(sdBox(lx, ly, 0, 0.21, 0.1, 0.03, 0.008), ink);
  };

  drawBot(-0.48, -0.06, 0.72);
  drawBot(0.48, -0.06, 0.72);
  drawBot(0, 0.02, 0.9);
  return col;
};

const sampleKingdomBanner: PropSampler = (x, y, pad) => {
  let col: Rgba = { r: 0, g: 0, b: 0, a: 0 };
  const paint = (d: number, c: Rgba) => {
    if (d <= 0) col = over(col, c);
  };
  const ink = hex('#13191D');
  const emeraldDark = hex('#1B4F32');
  const emeraldMid = hex('#297A4D');
  const goldDark = hex('#A87B22');
  const gold = hex('#F0C44D');
  const steel = hex('#9BAAB8');

  // Horizontal pole + finials
  paint(sdBox(x, y, 0, 0.68, 0.72 + pad, 0.06 + pad, 0.02), ink);
  paint(sdBox(x, y, 0, 0.68, 0.68, 0.04, 0.015), goldDark);
  paint(sdCircle(x, y, -0.72, 0.68, 0.09 + pad), ink);
  paint(sdCircle(x, y, -0.72, 0.68, 0.07), gold);
  paint(sdCircle(x, y, 0.72, 0.68, 0.09 + pad), ink);
  paint(sdCircle(x, y, 0.72, 0.68, 0.07), gold);
  // Hanging heraldic emerald banner + swallowtail tip
  paint(sdBox(x, y, 0, 0.08, 0.54 + pad, 0.58 + pad, 0.03), ink);
  paint(sdTriangle(x, y, 0, -0.82 - pad, -0.54 - pad, -0.42, 0.54 + pad, -0.42), ink);
  paint(sdBox(x, y, 0, 0.08, 0.5, 0.54, 0.02), emeraldDark);
  paint(sdTriangle(x, y, 0, -0.76, -0.5, -0.42, 0.5, -0.42), emeraldDark);
  paint(sdBox(x, y, 0, 0.08, 0.42, 0.48, 0.02), emeraldMid);
  // Gold trim border
  paint(sdBox(x, y, -0.44, 0.06, 0.025, 0.5, 0.01), gold);
  paint(sdBox(x, y, 0.44, 0.06, 0.025, 0.5, 0.01), gold);
  // Golden iron crown emblem in center
  paint(sdBox(x, y, 0, 0.04, 0.28, 0.12, 0.02), gold);
  paint(sdTriangle(x, y, -0.22, 0.34, -0.28, 0.08, -0.06, 0.08), gold);
  paint(sdTriangle(x, y, 0, 0.4, -0.12, 0.08, 0.12, 0.08), gold);
  paint(sdTriangle(x, y, 0.22, 0.34, 0.06, 0.08, 0.28, 0.08), gold);
  paint(sdCircle(x, y, 0, 0.04, 0.055), steel);
  return col;
};

const sampleStoneCastle: PropSampler = (x, y, pad) => {
  let col: Rgba = { r: 0, g: 0, b: 0, a: 0 };
  const paint = (d: number, c: Rgba) => {
    if (d <= 0) col = over(col, c);
  };
  const ink = hex('#141A24');
  const stoneDark = hex('#4B5868');
  const stoneMid = hex('#6F7E91');
  const stoneHi = hex('#9BAAB8');
  const roof = hex('#273B4E');
  const warmGlow = hex('#FFDA7B');

  // Flanking castle towers + conical spires
  for (const tx of [-0.52, 0.52]) {
    paint(sdBox(x, y, tx, -0.08, 0.22 + pad, 0.56 + pad, 0.03), ink);
    paint(sdTriangle(x, y, tx, 0.84 + pad, tx - 0.26 - pad, 0.44, tx + 0.26 + pad, 0.44), ink);
    paint(sdBox(x, y, tx, -0.08, 0.19, 0.53, 0.02), stoneDark);
    paint(sdBox(x, y, tx - 0.04, -0.08, 0.1, 0.5, 0.01), stoneMid);
    paint(sdTriangle(x, y, tx, 0.8, tx - 0.23, 0.45, tx + 0.23, 0.45), roof);
    paint(sdBox(x, y, tx, 0.18, 0.045, 0.09, 0.02), warmGlow);
  }
  // Central keep & battlements
  paint(sdBox(x, y, 0, -0.18, 0.48 + pad, 0.48 + pad, 0.03), ink);
  paint(sdBox(x, y, 0, -0.18, 0.44, 0.44, 0.02), stoneMid);
  for (const bx of [-0.34, -0.12, 0.12, 0.34]) {
    paint(sdBox(x, y, bx, 0.34, 0.08 + pad, 0.09 + pad, 0.01), ink);
    paint(sdBox(x, y, bx, 0.34, 0.06, 0.07, 0.01), stoneHi);
  }
  // Grand arched portcullis gate & lit keep windows
  paint(sdBox(x, y, 0, -0.44, 0.18, 0.22, 0.08), ink);
  paint(sdBox(x, y, -0.18, 0.02, 0.05, 0.1, 0.02), warmGlow);
  paint(sdBox(x, y, 0.18, 0.02, 0.05, 0.1, 0.02), warmGlow);
  return col;
};

const sampleFreezingTentCampfire: PropSampler = (x, y, pad) => {
  let col: Rgba = { r: 0, g: 0, b: 0, a: 0 };
  const paint = (d: number, c: Rgba) => {
    if (d <= 0) col = over(col, c);
  };
  const ink = hex('#1B1A1E');
  const canvasDark = hex('#887B68');
  const canvasLight = hex('#CFC2AE');
  const snow = hex('#EDF5FC');
  const interior = hex('#252024');
  const wood = hex('#593B25');
  const fireOuter = hex('#F05A24');
  const fireMid = hex('#FFA42E');
  const fireCore = hex('#FFF5B8');

  // Snowy A-frame nomad tent (left-center)
  paint(sdTriangle(x, y, -0.16, 0.66 + pad, -0.82 - pad, -0.48 - pad, 0.46 + pad, -0.48 - pad), ink);
  paint(sdTriangle(x, y, -0.16, 0.62, -0.78, -0.46, 0.42, -0.46), canvasDark);
  paint(sdTriangle(x, y, -0.16, 0.62, -0.74, -0.46, -0.14, -0.46), canvasLight);
  // Snow drift cap on tent ridge
  paint(sdTriangle(x, y, -0.16, 0.63, -0.44, 0.15, 0.1, 0.15), snow);
  // Dark tent flap opening
  paint(sdTriangle(x, y, -0.16, 0.1, -0.4, -0.46, 0.08, -0.46), interior);
  // Crackling campfire logs + bright flame on right front
  paint(sdBox(x, y, 0.5, -0.5, 0.28 + pad, 0.07 + pad, 0.03), ink);
  paint(sdBox(x, y, 0.5, -0.5, 0.25, 0.05, 0.02), wood);
  paint(sdCircle(x, y, 0.5, -0.32, 0.19 + pad), ink);
  paint(sdTriangle(x, y, 0.5, 0.14 + pad, 0.3 - pad, -0.34, 0.7 + pad, -0.34), ink);
  paint(sdCircle(x, y, 0.5, -0.32, 0.17), fireOuter);
  paint(sdTriangle(x, y, 0.5, 0.1, 0.33, -0.32, 0.67, -0.32), fireOuter);
  paint(sdCircle(x, y, 0.5, -0.33, 0.12), fireMid);
  paint(sdTriangle(x, y, 0.5, -0.02, 0.39, -0.32, 0.61, -0.32), fireMid);
  paint(sdCircle(x, y, 0.5, -0.35, 0.065), fireCore);
  return col;
};

const sampleMedicineBox: PropSampler = (x, y, pad) => {
  let col: Rgba = { r: 0, g: 0, b: 0, a: 0 };
  const paint = (d: number, c: Rgba) => {
    if (d <= 0) col = over(col, c);
  };
  const ink = hex('#241810');
  const woodDark = hex('#6B4426');
  const woodMid = hex('#9B663A');
  const woodHi = hex('#C48D5A');
  const brass = hex('#DFB048');
  const cream = hex('#F8F0DF');
  const red = hex('#C93432');

  // Carrying handle on top
  paint(sdRing(x, y, 0, 0.38, 0.2, 0.05 + pad), ink);
  paint(sdRing(x, y, 0, 0.38, 0.2, 0.035), brass);
  // Warm carved wooden medicine box body
  paint(sdBox(x, y, 0, -0.08, 0.66 + pad, 0.44 + pad, 0.06), ink);
  paint(sdBox(x, y, 0, -0.08, 0.62, 0.4, 0.05), woodDark);
  paint(sdBox(x, y, 0, -0.06, 0.56, 0.34, 0.04), woodMid);
  paint(sdBox(x, y, 0, 0.12, 0.56, 0.1, 0.03), woodHi);
  // Brass corner latches
  for (const bx of [-0.46, 0.46]) {
    paint(sdBox(x, y, bx, 0.12, 0.08, 0.08, 0.015), brass);
  }
  // Healer's cream badge + crimson apothecary cross
  paint(sdCircle(x, y, 0, -0.1, 0.21), cream);
  paint(sdBox(x, y, 0, -0.1, 0.14, 0.048, 0.01), red);
  paint(sdBox(x, y, 0, -0.1, 0.048, 0.14, 0.01), red);
  return col;
};

const sampleCrimsonDemonSigil: PropSampler = (x, y, pad) => {
  let col: Rgba = { r: 0, g: 0, b: 0, a: 0 };
  const paint = (d: number, c: Rgba) => {
    if (d <= 0) col = over(col, c);
  };
  const ink = hex('#24080C');
  const crimsonDark = hex('#7A121C');
  const crimsonBright = hex('#F03A38');
  const flameOrange = hex('#FF8C32');
  const coreGold = hex('#FFE694');

  // Outer arcane demon circle
  paint(sdRing(x, y, 0, 0, 0.72, 0.075 + pad), ink);
  paint(sdRing(x, y, 0, 0, 0.72, 0.055), crimsonDark);
  paint(sdRing(x, y, 0, 0, 0.72, 0.03), crimsonBright);
  paint(sdRing(x, y, 0, 0, 0.56, 0.025), flameOrange);
  // 5-pointed inverted arcane star lines
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    pts.push([Math.cos(a) * 0.66, Math.sin(a) * 0.66]);
  }
  const order = [0, 2, 4, 1, 3, 0];
  for (let i = 0; i < 5; i++) {
    const [ax, ay] = pts[order[i]];
    const [bx, by] = pts[order[i + 1]];
    paint(sdSegment(x, y, ax, ay, bx, by, 0.042 + pad * 0.6), ink);
    paint(sdSegment(x, y, ax, ay, bx, by, 0.028), crimsonBright);
    paint(sdSegment(x, y, ax, ay, bx, by, 0.012), coreGold);
  }
  // Glowing hellfire center eye/core
  paint(sdCircle(x, y, 0, 0, 0.17), crimsonDark);
  paint(sdCircle(x, y, 0, 0, 0.11), flameOrange);
  paint(sdCircle(x, y, 0, 0, 0.055), coreGold);
  return col;
};

function selectPropSampler(propId: string): PropSampler {
  const id = propId.toLowerCase();
  if (/throne/.test(id)) return sampleIronThrone;
  if (/robot|doombot|army|armies/.test(id)) return sampleIronRobots;
  if (/crown|banner|kingdom|doomstadt/.test(id)) return sampleKingdomBanner;
  if (/castle|fortress|citadel/.test(id)) return sampleStoneCastle;
  if (/tent|campfire|camp/.test(id)) return sampleFreezingTentCampfire;
  if (/medicine/.test(id)) return sampleMedicineBox;
  if (/demon|sigil|hellfire|bargain|pentagram/.test(id)) return sampleCrimsonDemonSigil;
  if (/compass|watch|chronometer|dial/.test(id)) return sampleBrassCompass;
  if (/ledger|book|journal|dossier|tome|file|folder|binder/.test(id)) return sampleCrimsonLedger;
  if (/key|lockpick/.test(id)) return sampleSilverKey;
  if (/canister|smoke|grenade|vial|flask|bottle|cylinder/.test(id)) return sampleSmokeCanister;
  if (/lantern|lamp|torch|beacon/.test(id)) return sampleStormLantern;
  if (/chest|box|crate|trunk|vault|case|briefcase|strongbox/.test(id)) return sampleIronChest;
  if (/map|scroll|blueprint|chart/.test(id)) return sampleScrollMap;
  return makeGenericArtifactSampler(propId);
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

export function encodeRgbaPng(width: number, height: number, rgba: Uint8Array): Buffer {
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const rowOff = y * (1 + width * 4);
    raw[rowOff] = 0;
    const srcOff = y * width * 4;
    raw.set(rgba.subarray(srcOff, srcOff + width * 4), rowOff + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * Generates a crisp supersampled transparent RGBA PNG (`alpha=0` background) for any propId
 * using pure deterministic SDF vector rasterization (zero external dependencies).
 */
export function renderProgrammaticPropPng(
  propId: string,
  outputPaths: string[],
  opts?: { size?: number; clarityBoost?: boolean }
): void {
  const size = opts?.size ?? 512;
  const outlinePad = opts?.clarityBoost ? 0.045 : 0.026;
  const sampler = selectPropSampler(propId);
  const rgba = new Uint8Array(size * size * 4);
  const ss = 2; // 2x2 supersampling (~15 ms at 512x512, crisp anti-aliased silhouettes)

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let aSum = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const u = (x + (sx + 0.5) / ss) / size;
          const v = (y + (sy + 0.5) / ss) / size;
          const nx = u * 2 - 1;
          const ny = 1 - v * 2;
          const c = sampler(nx, ny, outlinePad);
          rSum += c.r * c.a;
          gSum += c.g * c.a;
          bSum += c.b * c.a;
          aSum += c.a;
        }
      }
      const alpha = aSum / (ss * ss);
      const px = (y * size + x) * 4;
      if (alpha > 1e-4) {
        rgba[px] = Math.round(clamp(rSum / aSum, 0, 255));
        rgba[px + 1] = Math.round(clamp(gSum / aSum, 0, 255));
        rgba[px + 2] = Math.round(clamp(bSum / aSum, 0, 255));
        rgba[px + 3] = Math.round(clamp(alpha * 255, 0, 255));
      }
    }
  }

  const png = encodeRgbaPng(size, size, rgba);
  for (const outPath of outputPaths) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, png);
  }
}
