import path from 'node:path';
import type { z } from 'zod';
import { EpisodeSpecSchema, ShotSpecSchema, type EpisodeSpec } from '../../src/schema/episode';
import { loadAvailablePuppetRigs, type PuppetRigConfig } from '../../src/art/partSheetSlicer';
import { buildDoomLore60sV2Episode } from './episodeV2';

const SCENE_PUB = (name: string) => `episodes/doom-lore-60s/art/scenes/${name}.png`;

export interface BuildDoomV3Result {
  episode: EpisodeSpec;
  activePuppetCharacters: string[];
  activeParallaxShots: string[];
}

/**
 * Phase 2D Route B — Native 24 fps Hybrid Showcase (`doom-lore-60s` v3):
 * - Preserves `episodeV2.ts` and all cached v2 scene PNGs 100% untouched.
 * - Upgrades every character whose Exploded Part Sheet was sliced (`art/puppets/<id>/rig.json`)
 *   to live 24 fps `<Puppet25D />` + `<FaceKit25D />` + 3-plane `<ParallaxStage25D />`.
 * - Gracefully keeps cached v2 `<IllustratedScene25D />` art (rendered at native 24 fps)
 *   for any character whose part sheet was skipped due to quota limits — $0 API spend!
 * - Byte-for-byte identical `annotatedScript` / `cleanText` -> 100% cache hit on live ElevenLabs VO!
 */
export function buildDoomLore60sV3Episode(rootDir = process.cwd()): BuildDoomV3Result {
  const v2 = buildDoomLore60sV2Episode();
  const rigs: Record<string, PuppetRigConfig> = loadAvailablePuppetRigs(rootDir, 'doom-lore-60s');

  const activePuppetSet = new Set<string>();
  const activeParallaxShots: string[] = [];

  const v2Chapter = v2.chapters[0];
  const shots: Array<z.input<typeof ShotSpecSchema>> = v2Chapter.shots.map((baseShot) => {
    // S9b: Young Victor standing, walk-hopping in, shivering, blinking, & snapping expression beside snowy tent in S8_latveria_camp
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
          lighting: {
            brightness: 0.91,
            contrast: 1.05,
            saturate: 0.88,
            ambientHex: '#6F89C6',
            ambientOpacity: 0.24,
            rimHex: '#FF9E4C',
            rimOpacity: 0.22,
            rimAngleDeg: 195,
            shadowColor: 'rgba(18, 28, 60, 0.72)',
          },
          puppets: [
            {
              id: 'victor_child',
              rig: rigs.victor_child,
              facePreset: 'victor_child',
              pos: [1085, 922],
              scale: 0.62,
              facing: 'front',
              initialExpression: 'worried',
              initialLookTarget: 'left',
              initialArmLDeg: 6,
              initialArmRDeg: 6,
              initialHeadTiltDeg: 2,
              shiverAmp: 2.3,
              walkOnEntry: {
                fromPos: [1165, 916],
                toPos: [1085, 922],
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
                  armLDeg: 22,
                  armRDeg: 18,
                  armGestureDurationMs: 280,
                  headTiltDeg: -3,
                },
              ],
            },
          ],
          vfxPresets: ['snow', 'fire_flicker'],
          vignetteOpacity: 0.28,
          cameraMotion: {
            type: 'push_in',
            initialScale: 1.22,
            originX: 60,
            originY: 68,
            amount: 0.065,
            panX: -22,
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
          // Calibrated right outside Victor's left cheek with clean breathing margin
          anchorScreenPos: [950, 588],
          triggerAnchorId: 's9b_start',
          offsetMs: 60,
        },
      };
    }

    // S10: Werner walk-hopping into S8_latveria_camp carrying wooden medicine box while Young Victor looks up & smiles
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
          lighting: {
            brightness: 0.92,
            contrast: 1.04,
            saturate: 0.92,
            ambientHex: '#7A8FC2',
            ambientOpacity: 0.2,
            rimHex: '#FFA454',
            rimOpacity: 0.26,
            rimAngleDeg: 180,
            shadowColor: 'rgba(14, 22, 46, 0.54)',
          },
          puppets: [
            {
              id: 'werner',
              rig: rigs.werner,
              facePreset: 'werner',
              pos: [835, 915],
              scale: 0.84,
              facing: 'front',
              initialExpression: 'smile',
              initialLookTarget: 'right',
              initialArmLDeg: -24,
              initialArmRDeg: -24,
              initialHeadTiltDeg: -2,
              shiverAmp: 0,
              walkOnEntry: {
                fromPos: [540, 910],
                toPos: [835, 915],
                durationMs: 1200,
              },
              carriedProp: {
                publicPath: 'assets/props/wooden_medicine_box.png',
                width: 148,
                height: 112,
                offsetX: 0,
                offsetY: 18,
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
                  armLDeg: -18,
                  armRDeg: -18,
                  armGestureDurationMs: 280,
                  headTiltDeg: 2,
                },
              ],
            },
            {
              id: 'victor_child',
              rig: rigs.victor_child,
              facePreset: 'victor_child',
              pos: [1135, 918],
              scale: 0.64,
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
                  offsetMs: 80,
                  expression: 'smile',
                  lookTarget: 'up_left',
                  armLDeg: 24,
                  armRDeg: 12,
                  armGestureDurationMs: 280,
                  headTiltDeg: -4,
                },
              ],
            },
          ],
          vfxPresets: ['snow', 'fire_flicker', 'embers'],
          vignetteOpacity: 0.25,
          cameraMotion: {
            type: 'pan',
            initialScale: 1.14,
            originX: 52,
            originY: 66,
            amount: 0.04,
            panX: 32,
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
          anchorScreenPos: [760, 520],
          triggerAnchorId: 's10_werner',
          offsetMs: 0,
        },
      };
    }

    // S11: Cynthia stepping forward with 1-frame fierce brow snap and raised casting arms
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
              pos: [860, 915],
              scale: 0.82,
              facing: 'front',
              initialExpression: 'frown',
              initialLookTarget: 'right',
              initialArmLDeg: 18,
              initialArmRDeg: 22,
              initialHeadTiltDeg: 0,
              shiverAmp: 0,
              walkOnEntry: {
                fromPos: [770, 920],
                toPos: [860, 915],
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
          vfxPresets: ['embers', 'fire_flicker', 'snow'],
          vignetteOpacity: 0.34,
          cameraMotion: {
            type: 'push_in',
            initialScale: 1.16,
            originX: 50,
            originY: 60,
            amount: 0.06,
            easing: 'easeOutQuad',
            microBreathing: true,
          },
        },
      };
    }

    // S17: Scarred Victor striding with live walk-hop across snowy dusk mountain road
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
              pos: [1080, 945],
              scale: 0.82,
              facing: 'front',
              initialExpression: 'angry',
              initialLookTarget: 'camera',
              initialArmLDeg: 10,
              initialArmRDeg: 10,
              initialHeadTiltDeg: -2,
              shiverAmp: 0,
              walkOnEntry: {
                fromPos: [760, 935],
                toPos: [1080, 945],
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

    // S4: Armored Doom in S1_throne_hall raising both gauntlets casting live animated emerald arcane runes & lightning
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
              scale: 0.86,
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
          vfxPresets: ['emerald_sparks', 'cosmic_dust'],
          vignetteOpacity: 0.32,
          cameraMotion: {
            type: 'axial_punch',
            initialScale: 1.1,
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
    title: 'The Lore of Dr. Doom Told in Under 12 Minutes (Phase 2D 24fps Hybrid Puppet25D)',
    fps: 24,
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
  };
}

// Keep unused path import lint-clean if needed
void path;
