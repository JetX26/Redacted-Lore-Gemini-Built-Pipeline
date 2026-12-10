import { DEFAULT_FPS, type EpisodeSpec } from '../../src/schema/episode';

/**
 * Approved 10-Shot Vertical Slice: "The Machine & Expulsion" (~36 s @ 30 fps)
 * Strictly uses named inline anchors (`[[a:anchor_id]]`), literalChecklist per shot,
 * and backdropLuminance ("light" | "dark") per set state.
 */
export const verticalSliceEpisode: EpisodeSpec = {
  id: 'vertical-slice',
  title: 'The Machine & Expulsion',
  fps: DEFAULT_FPS,
  resolution: { width: 1920, height: 1080 },
  voice: {
    provider: 'elevenlabs',
    voiceId: 'local_narrator_baritone',
    modelId: 'eleven_multilingual_v2',
    speed: 1.06,
    stability: 0.6,
    style: 0.15,
  },
  props: {
    brass_headset: {
      assetPath: 'episodes/vertical-slice/assets/brass_headset.png',
      publicPath: 'assets/brass_headset.png',
      widthMeters: 0.84,
      heightMeters: 0.84,
    },
  },
  cast: {
    victor: {
      id: 'victor',
      displayName: 'victor',
      powerColorHex: '#38D878',
      variants: {
        student: {
          scale: 1.0,
          palette: {
            skin: '#F1BA92',
            hair: '#2D211B',
            primary: '#4B6349', // Olive-emerald college jacket matching dorm_wide.png
            secondary: '#6D8594', // Slate-blue inner tee
            trousers: '#37424F',
            shoes: '#242930',
          },
          outfitStyle: 'open_jacket',
          hairStyle: 'victor_swept',
          scarOverlay: 'none',
          sootOverlay: false,
        },
        singed_scarred: {
          scale: 1.0,
          palette: {
            skin: '#EAB08A',
            hair: '#221A17',
            primary: '#3F523E',
            secondary: '#5D707B',
            trousers: '#323B46',
            shoes: '#20242A',
          },
          outfitStyle: 'open_jacket',
          hairStyle: 'singed_tousled',
          scarOverlay: 'severe',
          sootOverlay: true,
        },
      },
    },
    reed: {
      id: 'reed',
      displayName: 'reed richards',
      variants: {
        student: {
          scale: 1.0,
          palette: {
            skin: '#F2BC95',
            hair: '#62432D',
            primary: '#E6E3DC', // Crisp white dress shirt matching fling_reed.png
            secondary: '#D6D3CB',
            trousers: '#786854',
            shoes: '#473628',
            accent: '#2C5AA0', // Royal blue necktie
          },
          outfitStyle: 'dress_shirt_tie',
          hairStyle: 'reed_parted',
          scarOverlay: 'none',
          sootOverlay: false,
        },
      },
    },
  },
  sets: {
    university_dorm_lab: {
      id: 'university_dorm_lab',
      kind: 'procedural_r3f',
      states: {
        study_day: {
          backdropLuminance: 'light',
          skyHex: ['#D5CCB8', '#B8AF9B'],
          wallTintHex: '#D8D0BE',
          ambientIntensity: 1.25,
          keyLightHex: '#FFF2D6',
          keyLightIntensity: 1.8,
          keyLightPos: [3.2, 6.2, 4.4],
          lampIntensity: 1.55,
          emeraldCoilIntensity: 0,
          godRayOpacity: 0.22,
          visibleGroups: ['corkboard_and_lamp', 'dorm_window', 'workbench_and_machine'],
          hiddenGroups: ['chalkboard_wall'],
          weather: 'dust_motes',
          ambienceMood: 'dorm_day',
        },
        chalkboard_angle: {
          backdropLuminance: 'dark',
          skyHex: ['#2B4536', '#21362B'],
          wallTintHex: '#596356',
          ambientIntensity: 1.05,
          keyLightHex: '#FFEED0',
          keyLightIntensity: 1.55,
          keyLightPos: [3.8, 5.8, 4.8],
          lampIntensity: 0.65,
          emeraldCoilIntensity: 0,
          godRayOpacity: 0.08,
          visibleGroups: ['chalkboard_wall'],
          hiddenGroups: ['corkboard_and_lamp', 'dorm_window', 'workbench_and_machine'],
          weather: 'dust_motes',
          ambienceMood: 'dorm_day',
        },
        surge_night: {
          backdropLuminance: 'dark',
          skyHex: ['#1A212C', '#11161F'],
          wallTintHex: '#66695C',
          ambientIntensity: 0.62,
          keyLightHex: '#B2CCE8',
          keyLightIntensity: 0.85,
          keyLightPos: [2.5, 5.2, 3.6],
          lampIntensity: 0.85,
          emeraldCoilIntensity: 2.15,
          godRayOpacity: 0,
          visibleGroups: ['corkboard_and_lamp', 'dorm_window', 'workbench_and_machine'],
          hiddenGroups: ['chalkboard_wall'],
          weather: 'sparks',
          ambienceMood: 'coil_surge',
        },
        aftermath_dim: {
          backdropLuminance: 'dark',
          skyHex: ['#2A303C', '#1D222B'],
          wallTintHex: '#868478',
          ambientIntensity: 0.72,
          keyLightHex: '#CEDBEF',
          keyLightIntensity: 1.05,
          keyLightPos: [-2.8, 5.4, 3.8],
          lampIntensity: 0.45,
          emeraldCoilIntensity: 0,
          godRayOpacity: 0.06,
          visibleGroups: ['corkboard_and_lamp', 'dorm_window', 'workbench_and_machine'],
          hiddenGroups: ['chalkboard_wall'],
          weather: 'ash',
          ambienceMood: 'aftermath_breeze',
        },
      },
      cameras: {
        wide_dorm: {
          pos: [-0.25, 1.95, 6.75],
          lookAt: [0.35, 1.38, -0.75],
          fov: 38,
        },
        mcu_victor_desk: {
          pos: [0.42, 1.56, 3.65],
          lookAt: [0.68, 1.38, -0.65],
          fov: 34,
        },
        chalkboard_medium: {
          pos: [-0.45, 1.52, 4.55],
          lookAt: [-0.45, 1.35, -0.45],
          fov: 35,
        },
        two_shot_warn: {
          pos: [-0.1, 1.56, 4.7],
          lookAt: [0.15, 1.32, -0.4],
          fov: 35,
        },
        mcu_angry_fling: {
          pos: [-0.45, 1.56, 4.45],
          lookAt: [-0.3, 1.36, -0.35],
          fov: 35,
        },
        tight_workbench: {
          pos: [0.72, 1.54, 3.35],
          lookAt: [1.18, 1.34, -0.95],
          fov: 35,
        },
        surge_boom_wide: {
          pos: [0.55, 1.62, 4.35],
          lookAt: [1.05, 1.42, -0.85],
          fov: 37,
        },
        doorway_finale: {
          pos: [-3.15, 1.55, 3.65],
          lookAt: [-3.15, 1.36, -1.2],
          fov: 36,
        },
      },
    },
    doc_2d_stage: {
      id: 'doc_2d_stage',
      kind: '2d_document',
      states: {
        parchment_light: {
          backdropLuminance: 'light',
          skyHex: ['#FCECC8', '#EBD3A7'],
          wallTintHex: '#FCECC8',
          ambientIntensity: 1,
          keyLightHex: '#FFFFFF',
          keyLightIntensity: 1,
          keyLightPos: [0, 5, 5],
          lampIntensity: 0,
          emeraldCoilIntensity: 0,
          godRayOpacity: 0,
          visibleGroups: [],
          hiddenGroups: [],
          weather: 'none',
          ambienceMood: 'dorm_day',
        },
        diploma_light: {
          backdropLuminance: 'light',
          skyHex: ['#FFF4DC', '#E8D6B4'],
          wallTintHex: '#FFF4DC',
          ambientIntensity: 1,
          keyLightHex: '#FFFFFF',
          keyLightIntensity: 1,
          keyLightPos: [0, 5, 5],
          lampIntensity: 0,
          emeraldCoilIntensity: 0,
          godRayOpacity: 0,
          visibleGroups: [],
          hiddenGroups: [],
          weather: 'none',
          ambienceMood: 'dorm_day',
        },
      },
      cameras: {
        flat_doc: {
          pos: [0, 0, 5],
          lookAt: [0, 0, 0],
          fov: 35,
        },
      },
    },
  },
  chapters: [
    {
      id: 'ch1_machine_expulsion',
      title: 'The Machine & Expulsion',
      annotatedScript:
        "[[a:s1_open]] At Empire State University, [[a:s2_victor]] a student named Victor von Doom built a [[a:s2_headset]] brass copper-coil headset in his dorm room to speak to the dead. [[a:s3_reed_in]] His roommate, [[a:s3_reed_name]] Reed Richards, walked in uninvited and glanced at Victor's notes. [[a:s4_parchment]] There were [[a:s4_c1]] three [[a:s4_c2]] fatal [[a:s4_c3]] errors in the math. [[a:s5_warn]] Reed [[a:s5_point]] pointed at the page and warned him the circuit would blow. [[a:s6_angry]] Victor [[a:s6_snap]] didn't like being corrected—he [[a:s6_fling]] threw Reed out of the room and [[a:s7_switch]] pulled the switch anyway. [[a:s8_boom]] The brass coils flared emerald and [[a:s8_flash]] detonated across the desk. [[a:s9_rugpull]] The university [[a:s9_stamp]] never gave Victor a doctorate. [[a:s10_out]] They gave him a one-way ticket out the door—and a brand-new [[a:s10_glare]] grudge against Reed Richards.",
      endHoldSec: 1.0,
      shots: [
        // S1: Wide dolly + window god-ray + dust motes; Victor tinkering with brass_headset.png; M3 + room tone
        {
          id: 'S1',
          archetype: 'T1',
          sync: {
            startAnchorId: 's1_open',
            cutRule: 'EXACT',
            transitionIn: 'hard_cut',
          },
          stage: {
            setId: 'university_dorm_lab',
            state: 'study_day',
            cameraPreset: 'wide_dorm',
            cameraMotion: {
              type: 'dolly',
              dollyDelta: [0.55, 0.02, -0.45],
              easing: 'linear',
              amount: 0.06,
              shakeDurationMs: 460,
              shakeIntensity: 0.2,
              punchScale: 1.14,
            },
          },
          actors: [
            {
              characterId: 'victor',
              variant: 'student',
              pos: [0.65, 0, -0.35],
              facing: 'right',
              initialPose: {
                eyes: 'normal',
                brows: 'neutral',
                mouth: 'neutral',
                armL: 'rest',
                armR: 'raised',
                lookTarget: 'prop',
              },
              initialCarryProp: 'none',
              actions: [],
            },
          ],
          vfx: [],
          audio: {
            musicCue: {
              mood: 'M3',
              trackId: 'm3_academic_chamber',
              transition: 'start',
              fadeMs: 120,
              gainDb: -19,
            },
            sfx: [],
            zeroSfxVacuum: false,
          },
          literalChecklist: {
            requiredEntities: ['victor'],
            requiredProps: ['brass_headset', 'mahogany_workbench', 'banker_lamp', 'dorm_window'],
            requiredAction: 'Victor tinkers beside brass copper-coil headset in sunlit dorm room',
            forbiddenDetails: ['iron_mask', 'latveria_throne', 'reed_richards'],
          },
        },

        // S2: Medium-CU push-in; Victor smug + 3D-projected IntroCallout `victor` (#111111) + UI pop; copper glint at s2_headset
        {
          id: 'S2',
          archetype: 'T3',
          sync: {
            startAnchorId: 's2_victor',
            cutRule: 'CUT_STD',
            transitionIn: 'hard_cut',
          },
          stage: {
            setId: 'university_dorm_lab',
            state: 'study_day',
            cameraPreset: 'mcu_victor_desk',
            cameraMotion: {
              type: 'push_in',
              amount: 0.08,
              easing: 'easeOutQuad',
              shakeDurationMs: 460,
              shakeIntensity: 0.2,
              punchScale: 1.14,
            },
            headsetGlintAnchorId: 's2_headset',
          },
          actors: [
            {
              characterId: 'victor',
              variant: 'student',
              pos: [0.58, 0, -0.45],
              facing: 'front',
              initialPose: {
                eyes: 'half_lidded',
                brows: 'smug_asym',
                mouth: 'smile',
                armL: 'cross',
                armR: 'cross',
                headTiltDeg: -3,
                lookTarget: 'camera',
              },
              initialCarryProp: 'none',
              actions: [
                {
                  triggerAnchorId: 's2_headset',
                  offsetMs: 0,
                  patchPose: {
                    lookTarget: 'prop',
                    armR: 'point',
                  },
                },
              ],
            },
          ],
          vfx: [],
          overlay: {
            kind: 'intro_callout',
            targetActorId: 'victor',
            text: 'victor',
            side: 'left',
            theme: 'auto',
            triggerAnchorId: 's2_victor',
            offsetMs: 0,
          },
          audio: {
            sfx: [
              {
                id: 'ui_pop',
                triggerAnchorId: 's2_victor',
                offsetMs: 0,
                gainDb: -14,
              },
            ],
            zeroSfxVacuum: false,
          },
          literalChecklist: {
            requiredEntities: ['victor'],
            requiredProps: ['brass_headset', 'callout_victor'],
            requiredAction: 'Smug Victor introduced with lowercase dark-ink callout and copper headset glint',
            forbiddenDetails: ['scar_overlay', 'white_callout_ink'],
          },
        },

        // S3: CUT_PRELAP; chalkboard_angle (dark); Reed walk-hop across rug + IntroCallout `reed richards` (#FFFFFF) + UI pop
        {
          id: 'S3',
          archetype: 'T3',
          sync: {
            startAnchorId: 's3_reed_in',
            cutRule: 'CUT_PRELAP',
            transitionIn: 'hard_cut',
          },
          stage: {
            setId: 'university_dorm_lab',
            state: 'chalkboard_angle',
            cameraPreset: 'chalkboard_medium',
            cameraMotion: {
              type: 'push_in',
              amount: 0.05,
              easing: 'linear',
              shakeDurationMs: 460,
              shakeIntensity: 0.2,
              punchScale: 1.14,
            },
          },
          actors: [
            {
              characterId: 'reed',
              variant: 'student',
              pos: [-0.85, 0, 0.2],
              facing: 'right',
              initialPose: {
                eyes: 'normal',
                brows: 'raised',
                mouth: 'smile',
                armL: 'rest',
                armR: 'wave',
                lookTarget: 'right',
              },
              initialCarryProp: 'none',
              walkOnEntry: {
                fromPos: [-2.65, 0, 0.25],
                toPos: [-0.95, 0, 0.2],
                durationMs: 1450,
              },
              actions: [
                {
                  triggerAnchorId: 's3_reed_name',
                  offsetMs: 650,
                  patchPose: {
                    eyes: 'normal',
                    brows: 'worried',
                    mouth: 'neutral',
                    armR: 'chin',
                    lookTarget: 'down',
                  },
                },
              ],
            },
          ],
          vfx: [],
          overlay: {
            kind: 'intro_callout',
            targetActorId: 'reed',
            text: 'reed richards',
            side: 'right',
            theme: 'auto',
            triggerAnchorId: 's3_reed_name',
            offsetMs: 0,
          },
          audio: {
            sfx: [
              {
                id: 'ui_pop',
                triggerAnchorId: 's3_reed_name',
                offsetMs: 0,
                gainDb: -14,
              },
            ],
            zeroSfxVacuum: false,
          },
          literalChecklist: {
            requiredEntities: ['reed'],
            requiredProps: ['chalkboard_equations', 'crimson_rug', 'callout_reed_richards'],
            requiredAction: 'Reed Richards hops in across rug over dark chalkboard with white-ink intro callout',
            forbiddenDetails: ['black_callout_ink', 'explosion_vfx'],
          },
        },

        // S4: CUT_LEAD; 2D parchment ("light"); 3 red-pen SVG trim-path circles + scratch SFX locked 0f; 1f 1.18x punch-in
        {
          id: 'S4',
          archetype: 'T4',
          sync: {
            startAnchorId: 's4_parchment',
            cutRule: 'CUT_LEAD',
            transitionIn: 'hard_cut',
          },
          stage: {
            setId: 'doc_2d_stage',
            state: 'parchment_light',
            cameraPreset: 'flat_doc',
          },
          actors: [],
          vfx: [],
          overlay: {
            kind: 'kinetic_doc',
            template: 'parchment',
            data: {
              title: 'the machine',
              circleAnchors: ['s4_c1', 's4_c2', 's4_c3'],
              punchInDelayMs: 220,
              punchInScale: 1.18,
            },
          },
          audio: {
            sfx: [
              { id: 'pen_scratch', triggerAnchorId: 's4_c1', offsetMs: 0, gainDb: -13 },
              { id: 'pen_scratch', triggerAnchorId: 's4_c2', offsetMs: 0, gainDb: -13 },
              { id: 'pen_scratch', triggerAnchorId: 's4_c3', offsetMs: 0, gainDb: -13 },
            ],
            zeroSfxVacuum: false,
          },
          literalChecklist: {
            requiredEntities: ['parchment_equations'],
            requiredProps: ['the_machine_notes', 'three_red_circles'],
            requiredAction: 'Three red-pen circles draw onto fatal math errors followed by 1.18x axial punch-in',
            forbiddenDetails: ['expelled_stamp', 'puppet_actors'],
          },
        },

        // S5: CUT_STD; Medium two-shot push-in; worried Reed 250ms easeOutBack point at s5_point; cold half-lidded Victor; M4 tension
        {
          id: 'S5',
          archetype: 'T1',
          sync: {
            startAnchorId: 's5_warn',
            cutRule: 'CUT_STD',
            transitionIn: 'hard_cut',
          },
          stage: {
            setId: 'university_dorm_lab',
            state: 'study_day',
            cameraPreset: 'two_shot_warn',
            cameraMotion: {
              type: 'push_in',
              amount: 0.07,
              easing: 'easeOutQuad',
              shakeDurationMs: 460,
              shakeIntensity: 0.2,
              punchScale: 1.14,
            },
          },
          actors: [
            {
              characterId: 'reed',
              variant: 'student',
              pos: [-0.85, 0, -0.15],
              facing: 'right',
              initialPose: {
                eyes: 'normal',
                brows: 'worried',
                mouth: 'frown',
                armL: 'rest',
                armR: 'rest',
                lookTarget: 'right',
              },
              initialCarryProp: 'none',
              actions: [
                {
                  triggerAnchorId: 's5_point',
                  offsetMs: 0,
                  patchPose: {
                    eyes: 'wide',
                    brows: 'worried',
                    mouth: 'open_gasp',
                    armR: 'point',
                    lookTarget: 'prop',
                  },
                },
              ],
            },
            {
              characterId: 'victor',
              variant: 'student',
              pos: [0.68, 0, -0.25],
              facing: 'left',
              initialPose: {
                eyes: 'half_lidded',
                brows: 'neutral',
                mouth: 'neutral',
                armL: 'cross',
                armR: 'cross',
                lookTarget: 'left',
              },
              initialCarryProp: 'none',
              actions: [
                {
                  triggerAnchorId: 's5_point',
                  offsetMs: 260,
                  patchPose: {
                    eyes: 'half_lidded',
                    brows: 'angry',
                    mouth: 'frown',
                  },
                },
              ],
            },
          ],
          vfx: [],
          audio: {
            musicCue: {
              mood: 'M4',
              trackId: 'm4_brooding_tension',
              transition: 'crossfade',
              fadeMs: 360,
              gainDb: -18,
            },
            sfx: [],
            zeroSfxVacuum: false,
          },
          literalChecklist: {
            requiredEntities: ['reed', 'victor'],
            requiredProps: ['mahogany_workbench', 'brass_headset', 'corkboard_blueprints'],
            requiredAction: 'Worried Reed points warningly at notes while cold half-lidded Victor stands arms crossed',
            forbiddenDetails: ['emerald_explosion', 'scar_overlay'],
          },
        },

        // S6: CUT_STD; Medium CU Victor; 1f angry snap at s6_snap; 250ms arm-fling toward door at s6_fling + cloth whoosh as Reed hops out
        {
          id: 'S6',
          archetype: 'T2',
          sync: {
            startAnchorId: 's6_angry',
            cutRule: 'CUT_STD',
            transitionIn: 'hard_cut',
          },
          stage: {
            setId: 'university_dorm_lab',
            state: 'study_day',
            cameraPreset: 'mcu_angry_fling',
            cameraMotion: {
              type: 'push_in',
              amount: 0.06,
              easing: 'linear',
              shakeDurationMs: 460,
              shakeIntensity: 0.2,
              punchScale: 1.14,
            },
          },
          actors: [
            {
              characterId: 'victor',
              variant: 'student',
              pos: [0.55, 0, -0.2],
              facing: 'left',
              initialPose: {
                eyes: 'half_lidded',
                brows: 'neutral',
                mouth: 'frown',
                armL: 'cross',
                armR: 'cross',
                lookTarget: 'left',
              },
              initialCarryProp: 'none',
              actions: [
                {
                  triggerAnchorId: 's6_snap',
                  offsetMs: 0,
                  patchPose: {
                    eyes: 'angry_squint',
                    brows: 'angry',
                    mouth: 'gritted',
                    headTiltDeg: 4,
                  },
                },
                {
                  triggerAnchorId: 's6_fling',
                  offsetMs: 0,
                  patchPose: {
                    eyes: 'angry_squint',
                    brows: 'angry',
                    mouth: 'shout',
                    armL: 'fling_door',
                    armR: 'rest',
                  },
                },
              ],
            },
            {
              characterId: 'reed',
              variant: 'student',
              pos: [-0.9, 0, -0.15],
              facing: 'right',
              initialPose: {
                eyes: 'normal',
                brows: 'worried',
                mouth: 'neutral',
                armL: 'rest',
                armR: 'raised',
                lookTarget: 'right',
              },
              initialCarryProp: 'none',
              actions: [
                {
                  triggerAnchorId: 's6_fling',
                  offsetMs: 0,
                  patchPose: {
                    eyes: 'wide',
                    brows: 'worried',
                    mouth: 'open_gasp',
                    armL: 'raised',
                    armR: 'raised',
                  },
                  walkTo: {
                    pos: [-4.25, 0, -0.35],
                    durationMs: 720,
                  },
                },
              ],
            },
          ],
          vfx: [],
          audio: {
            sfx: [
              {
                id: 'cloth_whoosh',
                triggerAnchorId: 's6_fling',
                offsetMs: 0,
                gainDb: -11,
              },
            ],
            zeroSfxVacuum: false,
          },
          literalChecklist: {
            requiredEntities: ['victor', 'reed'],
            requiredProps: ['dorm_doorway', 'corkboard_blueprints'],
            requiredAction: 'Victor snaps into angry glare and flings arm toward door as startled Reed hops out of frame',
            forbiddenDetails: ['scar_overlay', 'diploma_doc'],
          },
        },

        // S7: CUT_STD; surge_night (dark); Tight workbench + axial punch; Victor pulls knife-switch beside brass_headset.png + lever CLUNK + emerald bloom
        {
          id: 'S7',
          archetype: 'T2',
          sync: {
            startAnchorId: 's7_switch',
            cutRule: 'CUT_STD',
            transitionIn: 'hard_cut',
          },
          stage: {
            setId: 'university_dorm_lab',
            state: 'surge_night',
            cameraPreset: 'tight_workbench',
            cameraMotion: {
              type: 'axial_punch',
              amount: 0.05,
              easing: 'linear',
              punchTriggerAnchorId: 's7_switch',
              punchScale: 1.14,
              shakeDurationMs: 460,
              shakeIntensity: 0.2,
            },
            leverPullAnchorId: 's7_switch',
            emeraldSurgeAnchorId: 's7_switch',
          },
          actors: [
            {
              characterId: 'victor',
              variant: 'student',
              pos: [0.18, 0, -0.58],
              facing: 'right',
              initialPose: {
                eyes: 'angry_squint',
                brows: 'angry',
                mouth: 'gritted',
                armL: 'rest',
                armR: 'raised',
                lookTarget: 'prop',
              },
              initialCarryProp: 'none',
              actions: [
                {
                  triggerAnchorId: 's7_switch',
                  offsetMs: 0,
                  patchPose: {
                    armR: 'pull_lever',
                    eyes: 'angry_squint',
                    brows: 'angry',
                    mouth: 'gritted',
                  },
                },
              ],
            },
          ],
          vfx: [
            {
              id: 's7_emerald_flare',
              preset: 'emerald_flare',
              triggerAnchorId: 's7_switch',
              offsetMs: 40,
              durationMs: 1400,
              colorHex: '#38D878',
              pos: [1.62, 1.52, -0.92],
              scale: 0.9,
            },
            {
              id: 's7_lightning',
              preset: 'lightning_arc',
              triggerAnchorId: 's7_switch',
              offsetMs: 60,
              durationMs: 1300,
              colorHex: '#38D878',
              pos: [1.85, 1.95, -0.88],
              scale: 1.0,
            },
          ],
          audio: {
            sfx: [
              {
                id: 'lever_clunk',
                triggerAnchorId: 's7_switch',
                offsetMs: 0,
                gainDb: -9,
              },
            ],
            zeroSfxVacuum: false,
          },
          literalChecklist: {
            requiredEntities: ['victor'],
            requiredProps: ['knife_switch_console', 'brass_headset', 'copper_coils'],
            requiredAction: 'Victor pulls knife-switch beside brass headset triggering emerald light bloom and lever clunk',
            forbiddenDetails: ['reed_richards', 'daylight_godrays'],
          },
        },

        // S8: CUT_STD; surge_night (dark); Emerald flare -> 2D starburst + 1f white flash + damped camera shake + blast SFX at s8_flash -> 1f variant swap + smoke/dust burst
        {
          id: 'S8',
          archetype: 'T6',
          sync: {
            startAnchorId: 's8_boom',
            cutRule: 'CUT_STD',
            transitionIn: 'hard_cut',
          },
          stage: {
            setId: 'university_dorm_lab',
            state: 'surge_night',
            cameraPreset: 'surge_boom_wide',
            cameraMotion: {
              type: 'shake',
              amount: 0.08,
              easing: 'dampedShake',
              shakeTriggerAnchorId: 's8_flash',
              shakeDurationMs: 520,
              shakeIntensity: 0.28,
              punchScale: 1.14,
            },
            emeraldSurgeAnchorId: 's8_boom',
          },
          actors: [
            {
              characterId: 'victor',
              variant: 'student',
              pos: [0.12, 0, -0.45],
              facing: 'right',
              initialPose: {
                eyes: 'wide',
                brows: 'raised',
                mouth: 'open_gasp',
                armL: 'raised',
                armR: 'raised',
                lookTarget: 'prop',
              },
              initialCarryProp: 'none',
              actions: [
                {
                  triggerAnchorId: 's8_flash',
                  offsetMs: 34, // Exact 1-frame variant swap right after peak white flash!
                  swapVariant: 'singed_scarred',
                  patchPose: {
                    eyes: 'wide',
                    brows: 'worried',
                    mouth: 'open_gasp',
                    armL: 'raised',
                    armR: 'raised',
                    headTiltDeg: -8,
                    lookTarget: 'camera',
                  },
                },
              ],
            },
          ],
          vfx: [
            {
              id: 's8_pre_flare',
              preset: 'emerald_flare',
              triggerAnchorId: 's8_boom',
              offsetMs: 0,
              durationMs: 1800,
              colorHex: '#38D878',
              pos: [1.55, 1.55, -0.85],
              scale: 1.35,
            },
            {
              id: 's8_pre_arc',
              preset: 'lightning_arc',
              triggerAnchorId: 's8_boom',
              offsetMs: 0,
              durationMs: 1600,
              colorHex: '#52FF9A',
              pos: [1.55, 1.75, -0.78],
              scale: 1.25,
            },
            {
              id: 's8_starburst',
              preset: 'starburst',
              triggerAnchorId: 's8_flash',
              offsetMs: -34,
              durationMs: 240,
              colorHex: '#38D878',
              pos: [1.5, 1.5, -0.8],
              scale: 1.1,
            },
            {
              id: 's8_white_flash',
              preset: 'flash_1f',
              triggerAnchorId: 's8_flash',
              offsetMs: 0,
              durationMs: 34, // Crisp 1-frame white impact flash
              colorHex: '#FFFFFF',
              pos: [0, 0, 0],
              scale: 1,
            },
            {
              id: 's8_smoke',
              preset: 'smoke_dust_burst',
              triggerAnchorId: 's8_flash',
              offsetMs: 34,
              durationMs: 1100,
              pos: [1.15, 1.35, -0.55],
              scale: 1.25,
            },
          ],
          audio: {
            sfx: [
              {
                id: 'emerald_blast',
                triggerAnchorId: 's8_flash',
                offsetMs: 0,
                gainDb: -7,
              },
            ],
            zeroSfxVacuum: false,
          },
          literalChecklist: {
            requiredEntities: ['victor'],
            requiredProps: ['brass_headset', 'copper_coils', 'starburst_explosion', 'smoke_burst'],
            requiredAction: 'Emerald coils flare and detonate in starburst + 1f white flash + damped shake swapping Victor to singed_scarred',
            forbiddenDetails: ['reed_richards', 'diploma_doc'],
          },
        },

        // S9: CUT_LEAD; 2D diploma ("light"); MUSIC HARD-DROP RUG-PULL (0f, 15 ms fade -> silence) + rubber stamp slam + wooden THUNK revealing crimson -7° EXPELLED stamp at s9_stamp
        {
          id: 'S9',
          archetype: 'T4',
          sync: {
            startAnchorId: 's9_rugpull',
            cutRule: 'CUT_LEAD',
            transitionIn: 'hard_cut',
          },
          stage: {
            setId: 'doc_2d_stage',
            state: 'diploma_light',
            cameraPreset: 'flat_doc',
          },
          actors: [],
          vfx: [],
          overlay: {
            kind: 'kinetic_doc',
            template: 'diploma',
            data: {
              institution: 'THE UNIVERSITY',
              degreeTop: 'DOCTOR',
              degreeBottom: 'OF SCIENCE',
              recipient: 'Victor von Doom',
              deanSignature: 'H. Albrecht',
              stampText: 'EXPELLED',
              stampAngleDeg: -7,
              stampAnchorId: 's9_stamp',
            },
          },
          audio: {
            musicCue: {
              mood: 'SILENCE',
              trackId: 'silence_rugpull',
              transition: 'hard_drop',
              fadeMs: 15,
              gainDb: -96,
            },
            sfx: [
              {
                id: 'stamp_thunk',
                triggerAnchorId: 's9_stamp',
                offsetMs: 0,
                gainDb: -8,
              },
            ],
            zeroSfxVacuum: false,
          },
          literalChecklist: {
            requiredEntities: ['diploma_document'],
            requiredProps: ['rubber_stamp_arm', 'expelled_stamp_crimson'],
            requiredAction: 'Music hard-drops to silence as rubber stamp slams diploma revealing crimson -7 deg EXPELLED',
            forbiddenDetails: ['parchment_equations', 'background_music'],
          },
        },

        // S10: CUT_STD; aftermath_dim (dark); Slow CAM_PULL_FINALE (1.10 -> 1.00) + drifting ash; scarred Victor at doorway holding packed box; 1f cold gritted glare at s10_glare + 1.0 s hold; M2 solo piano (-21 dB), zero SFX vacuum on final 2 s
        {
          id: 'S10',
          archetype: 'T1',
          sync: {
            startAnchorId: 's10_out',
            cutRule: 'CUT_STD',
            transitionIn: 'hard_cut',
          },
          stage: {
            setId: 'university_dorm_lab',
            state: 'aftermath_dim',
            cameraPreset: 'doorway_finale',
            cameraMotion: {
              type: 'pull_out',
              amount: 0.1,
              easing: 'easeOutQuad',
              shakeDurationMs: 460,
              shakeIntensity: 0.2,
              punchScale: 1.14,
            },
          },
          actors: [
            {
              characterId: 'victor',
              variant: 'singed_scarred',
              pos: [-3.15, 0, -1.2],
              facing: 'front',
              initialPose: {
                eyes: 'half_lidded',
                brows: 'sad',
                mouth: 'frown',
                armL: 'hold_box',
                armR: 'hold_box',
                lookTarget: 'down',
              },
              initialCarryProp: 'packed_box',
              actions: [
                {
                  triggerAnchorId: 's10_glare',
                  offsetMs: 0,
                  patchPose: {
                    eyes: 'angry_squint',
                    brows: 'angry',
                    mouth: 'gritted',
                    armL: 'hold_box',
                    armR: 'hold_box',
                    headTiltDeg: 0,
                    lookTarget: 'camera',
                  },
                },
              ],
            },
          ],
          vfx: [],
          audio: {
            musicCue: {
              mood: 'M2',
              trackId: 'm2_solo_piano_coda',
              transition: 'crossfade',
              fadeMs: 260,
              gainDb: -21,
            },
            sfx: [],
            zeroSfxVacuum: true,
            zeroSfxTailSec: 2.0,
          },
          literalChecklist: {
            requiredEntities: ['victor_singed_scarred'],
            requiredProps: ['dorm_doorway', 'packed_box', 'drifting_ash'],
            requiredAction: 'Scarred Victor stands at dorm doorway holding packed box and snaps to cold gritted glare during slow pull-out',
            forbiddenDetails: ['reed_richards', 'sfx_in_final_2s'],
          },
        },
      ],
    },
  ],
};
