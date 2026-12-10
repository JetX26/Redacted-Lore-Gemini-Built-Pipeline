# Tech Stack & System Architecture Blueprint

> **Scope:** Objective, evidence-driven rendering-stack evaluation based strictly on what was observed across all `52:01` (`74,910` frames at `1080p24`) of [reference.mp4](file:///d:/Gemini%20Automation%20Test/research/reference.mp4) and [reference_magneto.mp4](file:///d:/Gemini%20Automation%20Test/research/reference_magneto.mp4), paired with a complete **Asset Sourcing/Generation Pipeline at 25–30 Minute Scale**, **Scene/Timeline Data Schema**, and **End-to-End Deterministic Build Pipeline** integrating mandatory **ElevenLabs API** and **FFmpeg**.

---

## 1. Ground-Truth Requirements Derived from the Reference Videos

Before comparing tools, here are the **non-negotiable technical requirements** dictated by our 52-minute forensic audit:

1. **Hybrid 3D + 2D Visual Engine (Not Pure 2D Slides):**
   - **88%–98% of shots** require flat-shaded **low-poly 3D architectural stages** with true perspective, smooth `24 fps` 3D camera dollies/push-ins (`ref2 00:03.88` UN conference table), real **directional cast shadows** on ground planes (`ref2 08:20`), localized warm point lights (`ref1 00:35` campfire), and subtle ambient occlusion.
   - **88%–91% of shots** require **modular 2D/2.5D character puppet rigs** standing inside those 3D stages with 1-frame expression/costume swaps, articulated 2D limb rotations, and ground-plane shadows.
   - **4%–12% of shots** require razor-sharp **2D vector graphics & UI overlays**: adaptive lowercase typography + bezier arrows (`T3`), Kurzgesagt-style 2D globes/maps/cosmos (`T5`), SVG trim-path kinetic parchment/blueprints (`T6`), and broadcast/lab HUD screens (`T7`).
2. **Long-Form Throughput & Determinism (`35,000–45,000` frames per episode):**
   - A 28-minute `1080p24` episode is **`40,320` frames** across `~750–900` shots.
   - Must support **scene-level chunked parallel rendering** (so editing Shot 412 does NOT re-render 40,000 frames!) and **100% frame-accurate determinism** (seeking directly to frame `N` produces the exact same pixels every time — essential for parallel workers and ElevenLabs word-timestamp alignment).
3. **Mandatory Constraints:**
   - **ElevenLabs API** (`/with-timestamps`) for voiceover + exact character/word alignment.
   - **FFmpeg** for silence-capping, 4-stem audio mixing, `loudnorm` mastering (`-10.5` to `-14 LUFS`, `LRA ~3 LU`), scene concatenation, and final H.264 High BT.709 `yuv420p` encoding.

---

## 2. Objective Rendering Stack Evaluation (Post-Inspection Comparison)

| Criterion | **1. Remotion + React Three Fiber (`@remotion/three`)** | **2. Pure 2D React + Remotion (DOM/SVG only)** | **3. Custom Headless Puppeteer Pipeline** | **4. Blender Headless (`bpy` + Eevee) + Remotion/FFmpeg** | **5. Motion Canvas** |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **3D Low-Poly Sets, Cast Shadows & 3D Dollies (92% of video)** | **Strong (9/10):** Real WebGL/Three.js 3D sets (`.glb`), real directional/point lights, soft shadow maps, true 3D camera dollies, flat-shaded toon materials — all controlled declaratively by `useCurrentFrame()`. | **Weak (3/10):** CSS 3D transforms lack real directional lighting, cast shadows, AO, and true 3D perspective furniture/trusses; looks noticeably flatter than references. | **Medium (6/10):** Can host Three.js in a page, *but* you must manually build frame-stepping clocks, WebGL sync, asset preloading, and crash recovery. | **Reference-Identical (10/10):** Literally matches the studio's exact shader quality (real AO, soft area shadows, volumetric god-rays, beveled low-poly sets). | **Poor (2/10):** Pure HTML5 Canvas2D; zero native 3D scene graph, shadow maps, or 3D camera perspective. |
| **Modular 2D/2.5D Puppet Rigs & Instant Pose Swaps** | **Excellent (9.5/10):** React/TypeScript JSON-driven puppets rendered as crisp layered billboard meshes/canvases inside R3F (with real cast shadows!) — trivial to swap eyes/brows/mouths/scars/outfits by frame. | **Excellent (9/10):** Clean SVG component puppets, though faking perspective shadows and 3D stage depth integration is clunky. | **Medium (7/10):** Same web tech as Remotion, but zero built-in timeline scrubber, visual studio preview, or deterministic React composition tooling. | **Medium-Hard (6/10):** Rigging/driving 2D sprite-swap faces & arm arcs via Python `bpy` works well once built, *but* iteration/debugging is much slower than React/TS. | **Good (8/10):** Clean TypeScript 2D rigging, but no 3D stage integration. |
| **2D Vector MG, Kinetic Docs, HUDs & Adaptive Typography** | **Best-in-Class (10/10):** Native HTML/CSS/SVG overlaid directly above the `<ThreeCanvas>` in the exact same React tree — SVG trim-path red circles, parchment docs, TV chyrons, adaptive callouts are effortless. | **Best-in-Class (10/10):** Native HTML/CSS/SVG. | **Good (8/10):** Native HTML/CSS/SVG, but manual font/layout readiness synchronization. | **Weak alone (4/10):** Blender's native typography/UI/HUD layout is painful; **requires** a 2D overlay pass (Remotion/SVG + FFmpeg alpha composite). | **Excellent (9/10):** Outstanding procedural 2D vector animation & SVG path drawing. |
| **Long-Form Render Speed (`40,000` frames, `1080p24`)** | **Fast with GPU/Concurrency (8/10):** With Angle/GPU WebGL acceleration + scene-chunked parallel workers (`~8–25 fps` aggregate on local GPU or fast cloud fan-out -> **`25–75 min`** total, or **`< 5 min`** on Lambda/multi-worker!). | **Fast (8.5/10):** `~15–35 fps` multi-core CPU (`~20–45 min` local). | **Slower & Fragile (4.5/10):** Per-frame PNG `page.screenshot()` IPC bottleneck (`~3–8 fps` single browser -> `80–220 min` for 28 min!), memory leaks on long renders, hard to parallelize cleanly. | **Very Fast GPU (9.5/10):** Blender Eevee Next renders flat-shaded low-poly `1080p` at **`20–60 fps`** on a single mid-range GPU -> **`12–30 min`** for an entire 28-minute film! | **Medium (6/10):** Single-threaded browser/Canvas export; awkward headless CI/batch scaling for 28-minute multi-scene episodes. |
| **Interactive Preview, Sync Debugging & Engineering Velocity** | **Best-in-Class (10/10):** Built-in Remotion Studio lets you scrub any frame with live ElevenLabs audio, inspect exact `-2 frame` pre-cuts, hot-reload React components, and share one TypeScript codebase across script, sync compiler, and renderer. | **Best-in-Class (10/10):** Full Remotion Studio workflow. | **Poor (3/10):** No live timeline scrubber; painful blind edit-render-check loop. | **Medium (6.5/10):** Blender viewport preview is great for 3D artists, poor for code-first JSON/ElevenLabs sync iteration. | **Good (8/10):** Great live 2D editor, weaker headless automation. |

### Concrete Stack Recommendation

#### **Primary Recommendation: React + Remotion + React Three Fiber (`@remotion/three`) + FFmpeg + ElevenLabs**
**Why it wins decisively over Puppeteer, Pure 2D Remotion, and Motion Canvas:**
1. **Why NOT Custom Puppeteer:** Remotion *already is* a battle-tested, frame-deterministic headless browser rendering engine with built-in parallel tab pooling, frame-accurate audio/video sync, visual Studio preview, React Three Fiber WebGL wait hooks (`delayRender` / `continueRender`), and scene-level CLI range rendering (`--frames=a-b`). Building a custom Puppeteer loop would burn weeks reinventing a slower, buggier subset of Remotion — with zero visual advantage.
2. **Why NOT Pure 2D Remotion (DOM/SVG alone):** Our 1080p inspection proved **92.6% of runtime** uses low-poly 3D sets with real perspective depth, cast ground shadows, and smooth 3D camera dollies. Pure 2D CSS/SVG cannot reproduce the UN conference dolly (`ref2 00:03.88`) or Cape Citadel ground shadows (`ref2 08:20`) cleanly.
3. **Why Remotion + React Three Fiber (`@remotion/three`) hits the exact sweet spot:**
   - **Single unified TypeScript codebase:** Your ElevenLabs alignment JSON, scene schema, 3D stage camera, 2.5D puppet rigs (billboard/extruded meshes casting real Three.js shadows onto 3D `.glb` sets!), 2D Kurzgesagt SVG scenes, kinetic parchment documents, TV HUDs, and adaptive callouts all live in ONE deterministic React frame function `render(frame)`.
   - **95%+ visual parity** with the reference videos using flat-shaded `MeshToonMaterial` / `MeshLambertMaterial` + soft PCF shadow maps + subtle post/radial contact shadows + procedural particle planes (`snow`, `dust`, `sparks`, `flames`) + HTML/SVG Layer 6 overlays.
   - **Rapid iteration + chunked FFmpeg assembly:** Render each narrative chapter/scene (`~150–400` frames each) independently to intermediate `.mp4` segments with content-hash caching, then concatenate + mux mastered 4-stem audio via **FFmpeg**.

#### **High-Fidelity Alternative (When to Choose Blender + Remotion Hybrid Instead):**
If your team has a dedicated Blender artist and prioritizes **100% exact global-illumination AO / volumetric god-ray fidelity** + fastest single-GPU local render speed (`~15–20 min` per 28-min video on an RTX GPU), run a **2-pass hybrid**:
- **Pass 1 (`Blender Headless bpy + Eevee Next`):** Consumes the exact same `TimelineCompiled.json` generated by our TypeScript ElevenLabs Sync Compiler to render the 3D low-poly sets + 2.5D puppet planes at `1080p24`.
- **Pass 2 (`Remotion 2D Overlay Pass` -> ProRes 4444 / WebM VP9 alpha):** Renders Layer 6 typography callouts, kinetic parchment/diploma inserts, TV broadcast HUDs, and 2D vector globe sequences.
- **Pass 3 (`FFmpeg`):** Composites Pass 2 over Pass 1 (`overlay=shortest=1`) and muxes the 4-stem mastered audio track.

> **Architectural Bonus:** Because **both** architectures consume the **exact same `EpisodeTimeline.json` scene schema** produced by the ElevenLabs Sync Compiler, you can start on **Remotion + React Three Fiber** in Phase 2 for maximum engineering speed and zero Blender dependency, while retaining a clean upgrade seam to swap the 3D stage backend later if ever desired!

---

## 3. Asset Taxonomy & 25–30 Minute Scale Sourcing/Generation Pipeline

To produce 25–30 minute episodes (`~750–850` shots) reliably without months of manual artistry, **80/20 asset leverage is mandatory**. Here is the exact asset-creation pipeline mapped to every visual category observed in both videos:

| Asset Tier | % of Shots | Scale Needed per 28-Min Episode | Sourcing / Programmatic Generation Pipeline |
| :--- | :---: | :--- | :--- |
| **1. Core 3D Low-Poly Sets (`.glb`)** | `88%–98%` | **15–22 reusable base sets** (multiplied via `3–4` lighting/damage states = `60+` virtual locations!) | **Modular Kitbashing + State Variants:** Author/source lightweight flat-shaded low-poly `.glb` rooms/exteriors (Synty/Kenney-style low-poly packs, custom Blender kitbash templates, or AI concept -> Tripo/Meshy low-poly retopology + flat-material pass). Tag sub-meshes semantically (`lights_day`, `lights_night`, `props_ruined`, `props_festive`, `banners_factionA`) so a single `.glb` dynamically morphs across 4 eras via JSON flags! |
| **2. Modular Puppet Rigs (JSON + SVG/Canvas Parts)** | `88%–91%` | **1–2 hero protagonists** (`4–6` age/costume variants) + **10–15 named cast** + **5 generic crowd templates** | **Parametric Puppet Generator:** Build ONE universal skeletal rig (`head`, `eyes`, `brows`, `mouth`, `hair/helmet`, `torso`, `cape`, `armL/R`, `legL/R`, `scarOverlay`, `propSlot`). Define every character purely as a declarative JSON descriptor referencing reusable SVG layer parts + hex palette overrides (`skin`, `hair`, `primary`, `secondary`). **Creating a brand-new supporting character takes `< 10 minutes`** instead of rigging from scratch! |
| **3. Procedural 2D Vector Motion Graphics (`T5`)** | `2%–12%` | **4–6 parameterized components** reused `10–25` times | **Code-First Parametric React/SVG Components:** Build reusable data-driven scenes once: `<VectorEarthGlobe flags={} rings={} eclipse={} />`, `<PastelThoughtCloud subject={} />`, `<MultiverseBubbles />`, `<IsometricIsland />`, `<CosmicBackdrop />`. Reused across every episode with zero redraw cost. |
| **4. Kinetic Documents & HUDs (`T6`, `T7`)** | `2%–11%` | **5 parameterized templates** (`parchment`, `diploma/dossier`, `passport`, `TV broadcast`, `lab monitor`) | **Pure HTML/CSS/SVG Data Components:** Feed JSON text/numbers/stamp strings (`"EXPELLED"`, `"MAGNETO"`, `"HERO OF THE HOUR"`, `"field = 432.07"`) directly into styled React components with built-in SVG trim-path red circles, green checkmarks, rubber-stamp arm slam animations, and live graph bars. |
| **5. Screen-Space Typography (`T3`)** | `4%–12%` | **1 universal component** | **`<IntroCallout text="doctor doom" side="left" targetXY={[x,y]} theme="auto" />`:** Auto-lowercases string, draws quadratic bezier arrow to target anchor, and automatically flips `#FFFFFF` vs `#111111` based on scene luminance metadata! |
| **6. Procedural VFX & Weather Library** | `27%–39%` | **~12 reusable parameterized presets** | **Deterministic Seeded Shaders / SVG Sprites:** `<MagicPalmGlow color="#A848F0" />`, `<StarburstExplosion colors={} />`, `<DustPuffBurst />`, `<WeatherLayer type="snow|rain|embers|dust|fireflies" />`, `<FlatFlame />`, `<PortalIris />`, `<EnergyTether from={} to={} />`. Parameterized purely by hex color & seed. |
| **7. Audio Library (Music Stems + Foley)** | `100%` | **7 mood folders (`M1–M7`, ~25 loopable tracks)** + **~60 curated Foley/SFX `.wav` clips** | Maintain a tagged local audio library (`audio_manifest.json`) indexed by mood/BPM/energy (`1–5`) and SFX event ID (`ui_pop`, `stamp_thunk`, `poof_magic`, `sword_shing`, `lever_clunk`, `explosion_boom`, `lightning_crackle`). Declaratively referenced in shot JSON and mixed automatically by FFmpeg. |

---

## 4. Programmer-Oriented Blueprint: Data Schema & Component Primitives

### 4.1 Core TypeScript / JSON Episode Schema (`EpisodeSpec` -> `CompiledTimeline`)

```typescript
export type FPS = 24;

export interface EpisodeSpec {
  id: string;
  title: string;
  fps: FPS;                      // Locked to 24
  resolution: { width: 1920; height: 1080 };
  voice: {
    provider: "elevenlabs";
    voiceId: string;
    modelId: string;
    speed: number;               // Target ~1.06–1.10 -> 190–205 WPM post-trimmed
    stability: number;           // 0.55–0.65
    style: number;               // 0.10–0.20
  };
  cast: Record<string, CharacterRigSpec>;
  sets: Record<string, StageSetSpec>;
  chapters: ChapterSpec[];
}

export interface CharacterRigSpec {
  id: string;
  displayName: string;           // Auto-lowercased for T3 callouts
  powerColorHex?: string;        // e.g. "#38D878" (Doom), "#A848F0" (Magneto)
  variants: Record<string, {     // e.g. "child", "adult", "armored", "helmetless", "scarred"
    scale: number;
    palette: { skin: string; hair: string; primary: string; secondary: string; accent?: string };
    headPart: string;
    hairOrHelmetPart?: string;
    outfitPart: string;
    capePart?: string;
    scarOverlay?: "none" | "thin" | "severe";
  }>;
}

export interface StageSetSpec {
  id: string;
  kind: "3d_glb" | "2d_vector" | "pastel_dream";
  assetPath?: string;            // e.g. "assets/sets/throne_room.glb"
  states: Record<string, {       // e.g. "day", "night", "ruined", "curfew"
    skyHex: [string, string];
    ambientIntensity: number;
    keyLightHex: string;
    keyLightPos: [number, number, number];
    visibleGroups: string[];
    hiddenGroups?: string[];
    weather?: "none" | "snow" | "rain" | "embers" | "dust_motes" | "fireflies";
  }>;
  cameras: Record<string, {      // Reusable presets: "wide", "medium", "closeup_L", "closeup_R", "ots"
    pos: [number, number, number];
    lookAt: [number, number, number];
    fov: number;
  }>;
}

export interface ShotSpec {
  id: string;
  archetype: "T1" | "T2" | "T3" | "T4" | "T5" | "T6" | "T7" | "T8" | "T9" | "T10";
  // Narration anchor (resolved automatically into exact startFrame / endFrame by ElevenLabs compiler!)
  sync: {
    startAnchorWordIdx: number;  // Index into chapter narration words
    cutRule: "CUT_STD" | "CUT_LEAD" | "CUT_PRELAP" | "EXACT";
    transitionIn: "hard_cut" | "dissolve_6f" | "match_cut" | "axial_punch" | "whiteout";
  };
  stage: {
    setId: string;
    state: string;
    cameraPreset: string;
    cameraMotion?: {
      type: "static" | "push_in" | "pull_out" | "dolly" | "pan" | "shake";
      amount?: number;           // e.g. 0.08 = 8% slow push-in
      easing?: "linear" | "easeOutQuad" | "dampedShake";
    };
  };
  actors: Array<{
    characterId: string;
    variant: string;
    pos: [number, number, number]; // Ground-plane 3D coordinates (x, y, z)
    facing: "front" | "left" | "right" | "back";
    initialPose: PuppetPose;
    actions?: Array<{
      triggerWordIdx: number;    // Mid-shot word-anchored action!
      offsetFrames?: number;     // 0 or +1 frame
      patchPose?: Partial<PuppetPose>;
      swapVariant?: string;      // e.g. instant 1-frame costume/scar swap!
      walkTo?: { pos: [number, number, number]; durationFrames: number };
    }>;
  }>;
  vfx?: Array<{
    preset: "magic_palm" | "poof_swap" | "starburst" | "dust_puff" | "beam" | "flash_1f" | "portal_iris";
    triggerWordIdx: number;
    colorHex?: string;
    pos: [number, number, number];
  }>;
  overlay?:
    | { kind: "intro_callout"; text: string; side: "left" | "right"; theme: "auto" | "light" | "dark" }
    | { kind: "kinetic_doc"; template: "parchment" | "diploma" | "passport" | "dossier"; data: Record<string, unknown> }
    | { kind: "broadcast_hud"; headline: string; badge?: string; clock?: string };
  audio?: {
    musicCue?: { mood: "M1"|"M2"|"M3"|"M4"|"M5"|"M6"|"M7"; trackId: string; transition: "crossfade" | "hard_drop" };
    sfx?: Array<{ id: string; triggerWordIdx: number; gainDb?: number }>;
    zeroSfxVacuum?: boolean;     // Hard-mute SFX bus for peak emotional moments
  };
}

export interface PuppetPose {
  eyes: "normal" | "wide" | "half_lidded" | "closed_happy" | "closed_sad" | "wink";
  brows: "neutral" | "angry" | "sad" | "worried" | "raised" | "smug_asym";
  mouth: "neutral" | "smile" | "grin" | "frown" | "open_gasp" | "gritted" | "shout";
  armL: "rest" | "raised" | "point" | "cross" | "chin" | "heart" | "wave" | "magic_palm";
  armR: "rest" | "raised" | "point" | "cross" | "chin" | "heart" | "wave" | "magic_palm";
  headTiltDeg?: number;
}
```

### 4.2 Reusable Component & Motion Primitives Library
1. **`<Stage3D />` (`@remotion/three`):** Loads cached `.glb` set, toggles `visibleGroups`/`hiddenGroups`, applies lighting preset & soft shadow maps, renders `<WeatherLayer />` particles deterministically from `frame`.
2. **`<CameraRig />`:** Interpolates `pos`, `lookAt`, `fov` purely from `(localFrame, durationInFrames)` using our motion tokens (`CAM_PUSH_SLOW`, `CAM_PULL_FINALE`, `CAM_SHAKE_HIT`, `SNAP_INSTANT`).
3. **`<PuppetRig3D />`:** Renders modular flat-shaded SVG/Canvas puppet parts on layered Z-offset planes inside the 3D scene (`castShadow = true`), executing instant 1-frame facial/variant swaps, `6-frame` `easeOutBack` arm arcs, automatic `2-frame` procedural eye blinks (seeded by `characterId`), and South-Park waddle-hop walks.
4. **`<Overlay2DLayer />`:** Screen-space HTML/SVG container (`pointer-events: none`) housing `<IntroCallout />`, `<KineticDocument />` (with SVG `stroke-dashoffset` red circles & animated rubber stamp arm), `<BroadcastHUD />`, and `<VectorGlobe />`.
5. **`<VfxLayer />`:** Deterministic frame-pure VFX primitives (`MagicPalmGlow`, `StarburstExplosion`, `PoofSwapCloud`, `FlatFlame`, `DustPuffBurst`, `WhiteFlash1F`).

---

## 5. End-to-End Deterministic Build & Render Pipeline (25–30 Min Scale)

```
┌─────────────────────────┐     ┌──────────────────────────────┐     ┌───────────────────────────────┐
│  1. Script & Shot JSON  │────▶│  2. ElevenLabs Synthesis     │────▶│  3. Pause Cap & Sync Compiler │
│  (chapters + anchors)   │     │  /with-timestamps (per beat) │     │  (word -> exact 24fps frames) │
└─────────────────────────┘     └──────────────────────────────┘     └───────────────┬───────────────┘
                                                                                     │
         ┌───────────────────────────────────────────────────────────────────────────┘
         ▼
┌─────────────────────────────────────────┐     ┌─────────────────────────────────────────────┐
│  4. Chunked Parallel Video Render       │     │  5. FFmpeg 4-Stem Audio Mixing & Mastering  │
│  Remotion + R3F per chapter/scene chunk │     │  VO (-11.5 LUFS) + Music (-19 dB glue)      │
│  with SHA-256 content cache (1080p24)   │     │  + Frame-locked SFX + Ambience -> loudnorm  │
└───────────────────┬─────────────────────┘     └──────────────────────┬──────────────────────┘
                    │                                                  │
                    └────────────────────────┬─────────────────────────┘
                                             ▼
                    ┌──────────────────────────────────────────────────┐
                    │  6. FFmpeg Final Concat, Mux & Broadcast Encode  │
                    │  -c:v libx264 -profile:v high -pix_fmt yuv420p   │
                    │  -r 24 -colorspace bt709 -c:a aac -b:a 192k      │
                    └──────────────────────────────────────────────────┘
```

### Key Scalability Optimizations for 25–30 Minute Videos (`~40,000` Frames)
1. **Chapter/Scene Chunked Rendering + Content-Hash Caching:** Split the `40,000`-frame timeline into `~25–40` independent render chunks (`~45–60 s` each = `1,080–1,440` frames). Hash each chunk's `ShotSpec[]` + asset versions: editing 3 shots in Act IV re-renders only **1 chunk (`~45 s`)** instead of all 28 minutes!
2. **FFmpeg Lossless Segment Concat:** Render chunks to fast intermediate H.264 (`-crf 14` or ProRes) with identical stream params, stitch via `ffmpeg -f concat -safe 0 -i chunks.txt -c copy`, then perform one final mux + broadcast encode (`-crf 18 -preset slow -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -movflags +faststart`).
3. **WebGL Memory Stability in Long Renders:** Chunked rendering (spawning clean Remotion render jobs per ~1,200-frame chapter with `--gl=angle`) completely prevents Chromium/WebGL GPU memory accumulation over 40,000 frames.
4. **Automated QA Pre-Flight Checks (Before Rendering):**
   - Assert zero shots `< 16 frames` (`0.67 s`).
   - Assert zero narration silences `> 1.35 s` (except final outro tail).
   - Assert every `T3` callout string is lowercase and has contrasting ink (`#FFFFFF` vs `#111111`) against set luminance.
   - Assert every `musicCue.hard_drop` lands on an exact shot cut frame (`0 f` delta).
