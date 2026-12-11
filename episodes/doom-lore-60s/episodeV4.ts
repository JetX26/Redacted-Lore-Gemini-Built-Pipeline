import type { z } from 'zod';
import {
  EpisodeSpecSchema,
  PUPPET_AGE_SCALES,
  ShotSpecSchema,
  type EpisodeMusicCueDef,
  type EpisodeSpec,
  type IllustratedVfxPreset,
} from '../../src/schema/episode';
import { loadAvailablePuppetRigs, type PuppetRigConfig } from '../../src/art/partSheetSlicer';
import { buildDoomLore60sV2Episode } from './episodeV2';

const SCENE_PUB = (name: string) => `episodes/doom-lore-60s/art/scenes/${name}.png`;

export interface BuildDoomV4Result {
  episode: EpisodeSpec;
  activePuppetCharacters: string[];
  activeParallaxShots: string[];
  musicCueCount: number;
}

/**
 * Dynamic, scenario-driven Lyria 3 cue plan for `doom-lore-60s` v4.
 * Zero hardcoded track counts — `lyriaMusicGenerator.ts` iterates dynamically over every entry here
 * and caches each generated WAV by prompt hash under `assets/music/lyria/`.
 */
export const DOOM_V4_MUSIC_CUES: EpisodeMusicCueDef[] = [
  {
    trackId: 'v4_throne_majesty',
    mood: 'M6',
    scenarioPrompt:
      'Monumental dark regal cinematic orchestral score for an armored sovereign seated on a cosmic marble iron throne, deep pipe organ pedal, noble low brass horns, stately D minor strings, commanding imperial majesty, 86 BPM.',
    model: 'lyria-3-clip-preview',
    loopCrossfadeMs: 1200,
  },
  {
    trackId: 'v4_lavender_dream',
    mood: 'M1',
    scenarioPrompt:
      'Ethereal pastel lavender dreamscape underscore, delicate crystalline celesta arpeggios, soft warm concert harp, weightless shimmering high strings in F major, peaceful magical reverie, 82 BPM.',
    model: 'lyria-3-clip-preview',
    loopCrossfadeMs: 1200,
  },
  {
    trackId: 'v4_latveria_winter',
    mood: 'M2',
    scenarioPrompt:
      'Melancholic Eastern European winter documentary underscore, tender sparse solo felt piano, hushed nostalgic cello and wintry muted chamber strings in D minor, gentle cold-night intimacy, 74 BPM.',
    model: 'lyria-3-clip-preview',
    loopCrossfadeMs: 1200,
  },
  {
    trackId: 'v4_occult_hellfire',
    mood: 'M4',
    scenarioPrompt:
      'Brooding dark occult fantasy underscore escalating into roaring hellfire intensity, grim bowed solo cello drone, sinister low brass swells, urgent minor string tremolos and ominous distant timpani pulse, 114 BPM.',
    model: 'lyria-3-clip-preview',
    loopCrossfadeMs: 1000,
  },
  {
    trackId: 'v4_university_lab',
    mood: 'M3',
    scenarioPrompt:
      'Focused 1950s American university laboratory chamber underscore, crisp rhythmic pizzicato strings, inquisitive warm felt piano ostinato, light woodwind pulse and intellectual scientific momentum in D minor, 106 BPM.',
    model: 'lyria-3-clip-preview',
    loopCrossfadeMs: 1000,
  },
  {
    trackId: 'v4_snowy_march_conquest',
    mood: 'M5',
    scenarioPrompt:
      'Resolute dark winter march building toward royal conquest, steady determined low orchestral percussion and snare cadence, stern minor brass ostinato, driving cellos and triumphant dark majesty, 100 BPM.',
    model: 'lyria-3-clip-preview',
    loopCrossfadeMs: 1000,
  },
  {
    trackId: 'v4_imperial_finale',
    mood: 'M7',
    scenarioPrompt:
      'Monumental grand imperial finale orchestral chord in D minor, towering resonant low brass, deep cathedral pipe organ pedal, sweeping dark strings holding a chilling sovereign resolution, slow 76 BPM.',
    model: 'lyria-3-clip-preview',
    loopCrossfadeMs: 1200,
  },
];

/**
 * Per-shot 24 fps environmental animation presets applied to illustrated shots
 * so every single beat has subtle, targeted, world-locked motion.
 */
const V4_ILLUSTRATED_ENV_FX: Record<string, IllustratedVfxPreset[]> = {
  S1: ['throne_hall_fx', 'cosmic_dust'],
  S2: ['throne_hall_fx', 'cosmic_dust'],
  S3: ['doombot_glints', 'dust_motes'],
  S4: ['throne_hall_fx', 'arcane_rune_rings', 'emerald_sparks'],
  S5: ['kingdom_shimmer', 'snow'],
  S6: ['dream_sparkles'],
  S7: [], // Deliberate dead-still 0f rug-pull silence
  S8: ['campfire_flame', 'snow', 'fire_flicker'],
  S9a: ['moonlit_clouds', 'snow'],
  S9b: ['campfire_flame', 'snow', 'fire_flicker'],
  S10: ['campfire_flame', 'snow', 'fire_flicker', 'embers'],
  S11: ['ritual_circle_pulse', 'embers', 'fire_flicker', 'snow'],
  S12: ['hellfire_turbulence', 'embers', 'fire_flicker'],
  S13: ['god_rays', 'dust_motes'],
  S15: ['emerald_lightning', 'emerald_sparks'],
  S17: ['snow'],
  S18: ['doomstadt_lamps', 'snow', 'dust_motes'],
  S19: ['throne_hall_fx', 'cosmic_dust', 'emerald_sparks'],
};

/**
 * Phase 2E — Native 24 fps Full Cast + Accurate Proportions + Animated Scene Elements + Dynamic Lyria 3 Score (`v4`):
 * - Uses every sliced `<Puppet25D />` rig available (`victor_child`, `werner`, plus `cynthia`, `victor_student`, `armored_doom` whenever present)
 * - Calibrates character heights via explicit `floorY`, `adultHeightPx`, `ageScale` (0.72x child, 1.0x adult, 1.08x armored), and depth perspective scaling
 * - Animates key environmental elements at 24 fps across every shot
 * - Drives background music 100% dynamically from `episode.musicCues[]` via Lyria 3
 * - Byte-for-byte identical `annotatedScript` / `cleanText` -> 100% cache hit on live ElevenLabs VO ($0.00)!
 */
export function buildDoomLore60sV4Episode(rootDir = process.cwd()): BuildDoomV4Result {
  const v2 = buildDoomLore60sV2Episode();
  const rigs: Record<string, PuppetRigConfig> = loadAvailablePuppetRigs(rootDir, 'doom-lore-60s');

  const activePuppetSet = new Set<string>();
  const activeParallaxShots: string[] = [];

  const v2Chapter = v2.chapters[0];
  const shots: Array<z.input<typeof ShotSpecSchema>> = v2Chapter.shots.map((rawBaseShot) => {
    // 1. Apply V4 dynamic scenario-matched music cues across every tonal/location pivot
    const baseAudio = rawBaseShot.audio ?? { sfx: [], zeroSfxVacuum: false };
    let v4MusicCue = baseAudio.musicCue;

    if (rawBaseShot.id === 'S1') {
      v4MusicCue = { mood: 'M6', trackId: 'v4_throne_majesty', transition: 'start', fadeMs: 180, gainDb: -19 };
    } else if (rawBaseShot.id === 'S6') {
      v4MusicCue = { mood: 'M1', trackId: 'v4_lavender_dream', transition: 'crossfade', fadeMs: 300, gainDb: -19 };
    } else if (rawBaseShot.id === 'S7') {
      v4MusicCue = { mood: 'SILENCE', trackId: 'silence_hard_drop', transition: 'hard_drop', fadeMs: 15, gainDb: -60 };
    } else if (rawBaseShot.id === 'S8') {
      v4MusicCue = { mood: 'M2', trackId: 'v4_latveria_winter', transition: 'start', fadeMs: 280, gainDb: -19 };
    } else if (rawBaseShot.id === 'S11') {
      v4MusicCue = { mood: 'M4', trackId: 'v4_occult_hellfire', transition: 'crossfade', fadeMs: 300, gainDb: -18.5 };
    } else if (rawBaseShot.id === 'S13') {
      v4MusicCue = { mood: 'M3', trackId: 'v4_university_lab', transition: 'crossfade', fadeMs: 300, gainDb: -19 };
    } else if (rawBaseShot.id === 'S15') {
      // Keep S13–S15 chamber pulse continuous right into the S16 EXPELLED deadpan rug-pull
      v4MusicCue = undefined;
    } else if (rawBaseShot.id === 'S16') {
      // Exact 0f (15 ms) deadpan hard-drop silence as EXPELLED slams onto diploma
      v4MusicCue = { mood: 'SILENCE', trackId: 'silence_hard_drop', transition: 'hard_drop', fadeMs: 15, gainDb: -60 };
    } else if (rawBaseShot.id === 'S17') {
      v4MusicCue = { mood: 'M5', trackId: 'v4_snowy_march_conquest', transition: 'start', fadeMs: 260, gainDb: -18.5 };
    } else if (rawBaseShot.id === 'S18') {
      // Continue resolute snowy march/conquest cue seamlessly through Doomstadt
      v4MusicCue = undefined;
    } else if (rawBaseShot.id === 'S19') {
      v4MusicCue = { mood: 'M7', trackId: 'v4_imperial_finale', transition: 'crossfade', fadeMs: 320, gainDb: -18 };
    }

    const baseShot: z.input<typeof ShotSpecSchema> = {
      ...rawBaseShot,
      illustratedScene: rawBaseShot.illustratedScene
        ? {
            ...rawBaseShot.illustratedScene,
            vfxPresets: V4_ILLUSTRATED_ENV_FX[rawBaseShot.id] ?? rawBaseShot.illustratedScene.vfxPresets,
          }
        : undefined,
      audio: {
        ...baseAudio,
        musicCue: v4MusicCue,
      },
    };

    // 2. S9b: Young Victor (`victor_child`) — CALIBRATED ~18% smaller than v3 so he matches the tent, campfire & Romani wagons!
    if (baseShot.id === 'S9b' && rigs.victor_child) {
      activePuppetSet.add('victor_child');
      activeParallaxShots.push('S9b');
      return {
        ...baseShot,
        illustratedScene: undefined,
        parallaxStage: {
          backdropPublicPath: SCENE_PUB('S8_latveria_camp'),
          backdropDepth: 0.82,
          foregroundSilhouette: 'pine_trees_snow',
          foregroundDepth: 1.22,
          calibration: {
            floorY: 912,
            adultHeightPx: 465,
            perspectiveStrength: 0.14,
          },
          lighting: {
            brightness: 0.91,
            contrast: 1.05,
            saturate: 0.88,
            ambientHex: '#6F89C6',
            ambientOpacity: 0.24,
            rimHex: '#FF9E4C',
            rimOpacity: 0.24,
            rimAngleDeg: 195,
            shadowColor: 'rgba(18, 28, 60, 0.72)',
          },
          puppets: [
            {
              id: 'victor_child',
              rig: rigs.victor_child,
              facePreset: 'victor_child',
              pos: [1082, 912],
              scale: 1.0,
              ageScale: PUPPET_AGE_SCALES.child,
              facing: 'front',
              initialExpression: 'worried',
              initialLookTarget: 'left',
              initialArmLDeg: 6,
              initialArmRDeg: 6,
              initialHeadTiltDeg: 2,
              shiverAmp: 2.2,
              walkOnEntry: {
                fromPos: [1152, 906],
                toPos: [1082, 912],
                durationMs: 640,
              },
              scarOverlay: false,
              arcaneHands: false,
              seed: 17,
              cues: [
                {
                  triggerAnchorId: 's9_tent',
                  offsetMs: 0,
                  expression: 'frown',
                  lookTarget: 'camera',
                  armLDeg: 20,
                  armRDeg: 16,
                  armGestureDurationMs: 280,
                  headTiltDeg: -3,
                },
              ],
            },
          ],
          vfxPresets: ['campfire_flame', 'snow', 'fire_flicker'],
          vignetteOpacity: 0.28,
          cameraMotion: {
            type: 'push_in',
            initialScale: 1.13,
            originX: 58,
            originY: 68,
            amount: 0.055,
            panX: -18,
            panY: -4,
            easing: 'easeOutQuad',
            microBreathing: true,
          },
        },
        overlay: {
          kind: 'intro_callout',
          targetActorId: 'doom',
          text: 'victor',
          side: 'left',
          theme: 'auto',
          // Calibrated right outside Young Victor's left cheek at his scaled 335px height
          anchorScreenPos: [978, 650],
          triggerAnchorId: 's9b_start',
          offsetMs: 60,
        },
      };
    }

    // 3. S10: Two-Puppet 24 fps Scene — Werner (adult 1.0x = 465px) walk-hopping in with wooden medicine box + Young Victor (child 0.72x = 335px)!
    if (baseShot.id === 'S10' && rigs.werner && rigs.victor_child) {
      activePuppetSet.add('werner');
      activePuppetSet.add('victor_child');
      activeParallaxShots.push('S10');
      return {
        ...baseShot,
        illustratedScene: undefined,
        parallaxStage: {
          backdropPublicPath: SCENE_PUB('S8_latveria_camp'),
          backdropDepth: 0.82,
          foregroundSilhouette: 'pine_trees_snow',
          foregroundDepth: 1.22,
          calibration: {
            floorY: 912,
            adultHeightPx: 465,
            perspectiveStrength: 0.14,
          },
          lighting: {
            brightness: 0.92,
            contrast: 1.04,
            saturate: 0.92,
            ambientHex: '#7A8FC2',
            ambientOpacity: 0.21,
            rimHex: '#FFA454',
            rimOpacity: 0.27,
            rimAngleDeg: 175,
            shadowColor: 'rgba(14, 22, 46, 0.62)',
          },
          puppets: [
            {
              id: 'werner',
              rig: rigs.werner,
              facePreset: 'werner',
              pos: [845, 912],
              scale: 1.0,
              ageScale: PUPPET_AGE_SCALES.adult,
              facing: 'front',
              initialExpression: 'smile',
              initialLookTarget: 'right',
              initialArmLDeg: 14,
              initialArmRDeg: 14,
              initialHeadTiltDeg: -2,
              shiverAmp: 0,
              walkOnEntry: {
                fromPos: [580, 906],
                toPos: [845, 912],
                durationMs: 1120,
              },
              carriedProp: {
                publicPath: 'assets/props/wooden_medicine_box.png',
                width: 190,
                height: 145,
                offsetX: -6,
                offsetY: -12,
                attachTo: 'arm_L',
              },
              scarOverlay: false,
              arcaneHands: false,
              seed: 23,
              cues: [
                {
                  triggerAnchorId: 's10_box',
                  offsetMs: 0,
                  expression: 'smile',
                  lookTarget: 'camera',
                  armLDeg: 30,
                  armRDeg: 16,
                  armGestureDurationMs: 280,
                  headTiltDeg: 2,
                },
              ],
            },
            {
              id: 'victor_child',
              rig: rigs.victor_child,
              facePreset: 'victor_child',
              pos: [1120, 915],
              scale: 1.0,
              ageScale: PUPPET_AGE_SCALES.child,
              facing: 'front',
              initialExpression: 'neutral',
              initialLookTarget: 'up_left',
              initialArmLDeg: 8,
              initialArmRDeg: 8,
              initialHeadTiltDeg: 3,
              shiverAmp: 0,
              scarOverlay: false,
              arcaneHands: false,
              seed: 17,
              cues: [
                {
                  triggerAnchorId: 's10_werner',
                  offsetMs: 60,
                  expression: 'smile',
                  lookTarget: 'up_left',
                  armLDeg: 22,
                  armRDeg: 12,
                  armGestureDurationMs: 280,
                  headTiltDeg: -4,
                },
              ],
            },
          ],
          vfxPresets: ['campfire_flame', 'snow', 'fire_flicker', 'embers'],
          vignetteOpacity: 0.25,
          cameraMotion: {
            type: 'pan',
            initialScale: 1.11,
            originX: 52,
            originY: 66,
            amount: 0.04,
            panX: 28,
            panY: 0,
            easing: 'easeInOutSine',
            microBreathing: true,
          },
        },
        overlay: {
          kind: 'intro_callout',
          targetActorId: 'werner',
          text: 'werner',
          side: 'left',
          theme: 'auto',
          anchorScreenPos: [735, 558],
          triggerAnchorId: 's10_werner',
          offsetMs: 0,
        },
      };
    }

    // 4. S11: Cynthia (activates automatically when cynthia part sheet is present, scaled cleanly against towering demon)
    if (baseShot.id === 'S11' && rigs.cynthia) {
      activePuppetSet.add('cynthia');
      activeParallaxShots.push('S11');
      return {
        ...baseShot,
        illustratedScene: undefined,
        parallaxStage: {
          backdropPublicPath: SCENE_PUB('S8_latveria_camp'),
          backdropDepth: 0.82,
          foregroundSilhouette: 'pine_trees_snow',
          foregroundDepth: 1.22,
          calibration: {
            floorY: 865,
            adultHeightPx: 375,
            perspectiveStrength: 0.14,
          },
          lighting: {
            brightness: 0.86,
            contrast: 1.1,
            saturate: 0.96,
            ambientHex: '#B8545A',
            ambientOpacity: 0.22,
            rimHex: '#FF4B2B',
            rimOpacity: 0.34,
            rimAngleDeg: 35,
            shadowColor: 'rgba(20, 8, 12, 0.62)',
          },
          puppets: [
            {
              id: 'cynthia',
              rig: rigs.cynthia,
              facePreset: 'cynthia',
              pos: [860, 865],
              scale: 1.0,
              ageScale: PUPPET_AGE_SCALES.adult,
              facing: 'front',
              initialExpression: 'frown',
              initialLookTarget: 'right',
              initialArmLDeg: 18,
              initialArmRDeg: 22,
              initialHeadTiltDeg: 0,
              shiverAmp: 0,
              walkOnEntry: {
                fromPos: [785, 870],
                toPos: [860, 865],
                durationMs: 680,
              },
              scarOverlay: false,
              arcaneHands: false,
              seed: 31,
              cues: [
                {
                  triggerAnchorId: 's11_demon',
                  offsetMs: -80,
                  expression: 'angry',
                  lookTarget: 'up_right',
                  armLDeg: 112,
                  armRDeg: 128,
                  armGestureDurationMs: 260,
                  headTiltDeg: -4,
                },
              ],
            },
          ],
          vfxPresets: ['ritual_circle_pulse', 'embers', 'fire_flicker', 'snow'],
          vignetteOpacity: 0.34,
          cameraMotion: {
            type: 'push_in',
            initialScale: 1.12,
            originX: 50,
            originY: 60,
            amount: 0.06,
            easing: 'easeOutQuad',
            microBreathing: true,
          },
        },
      };
    }

    // 5. S17: Scarred Victor striding across snowy road (activates automatically when victor_student part sheet is present)
    if (baseShot.id === 'S17' && rigs.victor_student) {
      activePuppetSet.add('victor_student');
      activeParallaxShots.push('S17');
      return {
        ...baseShot,
        illustratedScene: undefined,
        parallaxStage: {
          backdropPublicPath: SCENE_PUB('S9a_gothic_castle'),
          backdropDepth: 0.82,
          foregroundSilhouette: 'dusk_branches',
          foregroundDepth: 1.22,
          calibration: {
            floorY: 925,
            adultHeightPx: 465,
            perspectiveStrength: 0.18,
          },
          lighting: {
            brightness: 0.86,
            contrast: 1.06,
            saturate: 0.88,
            ambientHex: '#6376A4',
            ambientOpacity: 0.24,
            rimHex: '#D8A27A',
            rimOpacity: 0.2,
            rimAngleDeg: 270,
            shadowColor: 'rgba(10, 14, 28, 0.6)',
          },
          puppets: [
            {
              id: 'victor_student',
              rig: rigs.victor_student,
              facePreset: 'victor_student',
              pos: [1040, 928],
              scale: 1.0,
              ageScale: PUPPET_AGE_SCALES.adult,
              facing: 'front',
              initialExpression: 'angry',
              initialLookTarget: 'camera',
              initialArmLDeg: 10,
              initialArmRDeg: 10,
              initialHeadTiltDeg: -2,
              shiverAmp: 0,
              walkOnEntry: {
                fromPos: [760, 885],
                toPos: [1040, 928],
                durationMs: 1450,
              },
              scarOverlay: true,
              arcaneHands: false,
              seed: 41,
              cues: [],
            },
          ],
          vfxPresets: ['snow'],
          vignetteOpacity: 0.28,
          cameraMotion: {
            type: 'dolly',
            initialScale: 1.08,
            originX: 50,
            originY: 60,
            amount: 0.05,
            panX: -48,
            panY: 0,
            easing: 'linear',
            microBreathing: true,
          },
        },
      };
    }

    // 6. S4: Armored Doom between marble pillars casting emerald runes (activates automatically when armored_doom part sheet is present)
    if (baseShot.id === 'S4' && rigs.armored_doom) {
      activePuppetSet.add('armored_doom');
      activeParallaxShots.push('S4');
      return {
        ...baseShot,
        illustratedScene: undefined,
        parallaxStage: {
          backdropPublicPath: SCENE_PUB('S1_throne_hall'),
          backdropDepth: 0.82,
          foregroundSilhouette: 'stone_columns',
          foregroundDepth: 1.22,
          calibration: {
            floorY: 940,
            adultHeightPx: 410,
            perspectiveStrength: 0.14,
          },
          lighting: {
            brightness: 0.92,
            contrast: 1.08,
            saturate: 1.02,
            ambientHex: '#6EC89A',
            ambientOpacity: 0.16,
            rimHex: '#34F28B',
            rimOpacity: 0.36,
            rimAngleDeg: 270,
            shadowColor: 'rgba(8, 18, 16, 0.62)',
          },
          puppets: [
            {
              id: 'armored_doom',
              rig: rigs.armored_doom,
              facePreset: 'armored_doom',
              pos: [960, 940],
              scale: 1.0,
              ageScale: PUPPET_AGE_SCALES.armored,
              facing: 'front',
              initialExpression: 'neutral',
              initialLookTarget: 'camera',
              initialArmLDeg: 22,
              initialArmRDeg: 22,
              initialHeadTiltDeg: 0,
              shiverAmp: 0,
              scarOverlay: false,
              arcaneHands: true,
              seed: 53,
              cues: [
                {
                  triggerAnchorId: 's4_magic',
                  offsetMs: -40,
                  expression: 'angry',
                  lookTarget: 'camera',
                  armLDeg: 125,
                  armRDeg: 125,
                  armGestureDurationMs: 260,
                  headTiltDeg: 0,
                },
              ],
            },
          ],
          vfxPresets: ['throne_hall_fx', 'arcane_rune_rings', 'emerald_sparks', 'cosmic_dust'],
          vignetteOpacity: 0.32,
          cameraMotion: {
            type: 'axial_punch',
            initialScale: 1.08,
            originX: 50,
            originY: 56,
            amount: 0.04,
            easing: 'easeOutQuad',
            punchTriggerAnchorId: 's4_magic',
            punchScale: 1.09,
            microBreathing: true,
          },
        },
      };
    }

    return baseShot;
  });

  const episode = EpisodeSpecSchema.parse({
    ...v2,
    title: 'The Lore of Dr. Doom Told in Under 12 Minutes (Phase 2E 24fps Cast + Env FX + Lyria 3)',
    fps: 24,
    musicCues: DOOM_V4_MUSIC_CUES,
    chapters: [
      {
        ...v2Chapter,
        shots,
      },
    ],
  });

  return {
    episode,
    activePuppetCharacters: [...activePuppetSet],
    activeParallaxShots,
    musicCueCount: DOOM_V4_MUSIC_CUES.length,
  };
}
