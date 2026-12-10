import type { z } from 'zod';
import { DEFAULT_FPS, EpisodeSpecSchema, ShotSpecSchema, type EpisodeSpec } from '../../src/schema/episode';
import { buildAllRegisteredSets } from '../../src/remotion/sets/stageRegistry';
import { WorldStateLedger } from '../../src/director/worldStateLedger';

/**
 * Hand-Directed All-6-Modes EpisodeSpec: "The Lore of Dr. Doom Told in Under 12 Minutes" (60s Test)
 * Exercises all 6 engine stage modes:
 *   1. office_council (throne_chamber)
 *   2. mind_space (lavender_dream + 6f dream dissolve + 1f snap-heal -> 0f hard-drop rug-pull)
 *   3. outdoor_terrain (snow_mountain Latveria camp + castle vs. tent + Werner + Cynthia hellfire)
 *   4. university_dorm_lab (study_day workbench + surge_night lab detonation)
 *   5. doc_2d_stage (blueprint red-pen circles + crimson EXPELLED rubber stamp)
 *   6. street_exterior (marching home + DOOMSTADT banner/sign -> final CAM_PULL_FINALE)
 */
export function buildDoomLore60sEpisode(): EpisodeSpec {
  const sets = buildAllRegisteredSets();
  const ledger = new WorldStateLedger();

  const annotatedBeats: string[] = [
    '[[a:s1_start]] High above a fractured world sits an [[a:s1_throne]] iron throne.',
    '[[a:s2_start]] On it sits a man in a green cloak and a cold steel mask. His name is [[a:s2_doom]] Doctor Doom.',
    '[[a:s3_start]] He commands armies of [[a:s3_robots]] iron robots,',
    '[[a:s4_start]] bends [[a:s4_magic]] ancient magic,',
    '[[a:s5_start]] and rules an entire [[a:s5_kingdom]] kingdom without mercy.',
    '[[a:s6_start]] With a single [[a:s6_snap]] snap of his fingers, he could [[a:s6_erase]] erase the hideous scar beneath that mask.',
    "[[a:s7_start]] But he won't.",
    '[[a:s8_start]] To understand why, you have to go back to a snowy mountain camp in [[a:s8_latveria]] Latveria.',
    '[[a:s9_start]] Victor von Doom was not born in a [[a:s9_castle]] castle. He was born in a [[a:s9_tent]] freezing tent.',
    '[[a:s10_start]] His father, [[a:s10_werner]] Werner, was a gentle healer who carried nothing but a [[a:s10_box]] wooden medicine box.',
    '[[a:s11_start]] His mother, [[a:s11_cynthia]] Cynthia, was not gentle—she struck a dark bargain with a [[a:s11_demon]] demon,',
    '[[a:s12_start]] and [[a:s12_hellfire]] hellfire took her soul before Victor could stop it.',
    '[[a:s13_start]] Years later in an American university lab, Victor sketched an [[a:s13_machine]] impossible machine to bring her back.',
    '[[a:s14_start]] [[a:s14_c1]] One [[a:s14_c2]] miscalculation on his [[a:s14_c3]] blueprint',
    '[[a:s15_start]] [[a:s15_blew]] blew the lab apart, [[a:s15_scarred]] scarred his face,',
    '[[a:s16_start]] and got him stamped [[a:s16_expelled]] expelled.',
    '[[a:s17_start]] So he [[a:s17_marched]] marched home,',
    '[[a:s18_start]] conquered his own country, renamed the capital [[a:s18_doomstadt]] Doomstadt,',
    "[[a:s19_start]] and turned the world's most brilliant outcast into its most [[a:s19_king]] terrifying king.",
  ];

  const shots: Array<z.input<typeof ShotSpecSchema>> = [];

  // S1: Throne Chamber Establishing — Iron Throne
  ledger.setTimeOfDay('night');
  ledger.setActiveSet('office_council');
  ledger.registerActiveProp('iron_throne');
  shots.push({
    id: 'S1',
    archetype: 'T1',
    spokenClause: 'High above a fractured world sits an iron throne.',
    sync: { startAnchorId: 's1_start', cutRule: 'EXACT', transitionIn: 'hard_cut' },
    stage: {
      setId: 'office_council',
      state: 'throne_chamber',
      cameraPreset: 'wide_council',
      cameraMotion: { type: 'push_in', amount: 0.08, easing: 'easeOutQuad' },
    },
    actors: [],
    shotProps: [
      {
        id: 'S1_iron_throne',
        propId: 'iron_throne',
        slot: 'actor_center',
        posOverride: [0.0, 1.15, -0.75],
        scale: 1.05,
        initiallyVisible: true,
        rimGlow: true,
        rimColorHex: '#BFD8F5',
        behaviors: [{ type: 'glint', triggerAnchorId: 's1_throne', offsetMs: 0, durationMs: 420 }],
      },
    ],
    vfx: [],
    audio: {
      musicCue: { mood: 'M6', trackId: 'm6_iron_throne', transition: 'start', fadeMs: 180, gainDb: -18 },
      sfx: [{ id: 'metal_clink', triggerAnchorId: 's1_throne', offsetMs: 0, gainDb: -13 }],
      zeroSfxVacuum: false,
    },
    worldStateAfter: ledger.snapshot('S1'),
    literalChecklist: {
      requiredEntities: ['stage_office_council'],
      requiredProps: ['iron_throne'],
      requiredAction: 'Establish the dark jagged iron throne high in Doom’s throne chamber.',
      forbiddenDetails: ['unrelated_filler_props'],
    },
  });

  // S2: Armored Doctor Doom on Iron Throne + T3 IntroCallout "doctor doom"
  ledger.ensureCharacter('doom', 'armored_doom', 'office_council');
  ledger.enterActorInSet('doom', 'office_council');
  shots.push({
    id: 'S2',
    archetype: 'T3',
    spokenClause: 'On it sits a man in a green cloak and a cold steel mask. His name is Doctor Doom.',
    sync: { startAnchorId: 's2_start', cutRule: 'CUT_STD', transitionIn: 'hard_cut' },
    stage: {
      setId: 'office_council',
      state: 'throne_chamber',
      cameraPreset: 'table_two_shot',
      cameraMotion: { type: 'push_in', amount: 0.06, easing: 'easeOutQuad' },
    },
    actors: [
      {
        characterId: 'doom',
        variant: 'armored_doom',
        slot: 'actor_center',
        pos: [0.0, 0.08, -0.25],
        facing: 'front',
        initialPose: {
          eyes: 'angry_squint',
          brows: 'angry',
          mouth: 'frown',
          armL: 'cross',
          armR: 'cross',
          lookTarget: 'camera',
        },
        initialCarryProp: 'none',
        actions: [
          {
            triggerAnchorId: 's2_doom',
            offsetMs: 0,
            patchPose: { armL: 'rest', armR: 'raised', headTiltDeg: -3 },
          },
        ],
      },
    ],
    shotProps: [
      {
        id: 'S2_iron_throne',
        propId: 'iron_throne',
        slot: 'actor_center',
        posOverride: [0.0, 1.15, -0.78],
        scale: 1.05,
        initiallyVisible: true,
        rimGlow: true,
        rimColorHex: '#B6D4F2',
        behaviors: [],
      },
    ],
    vfx: [],
    overlay: {
      kind: 'intro_callout',
      targetActorId: 'doom',
      text: 'doctor doom',
      side: 'left',
      theme: 'auto',
      triggerAnchorId: 's2_doom',
      offsetMs: 0,
    },
    audio: {
      sfx: [{ id: 'ui_pop', triggerAnchorId: 's2_doom', offsetMs: 0, gainDb: -13 }],
      zeroSfxVacuum: false,
    },
    worldStateAfter: ledger.snapshot('S2'),
    literalChecklist: {
      requiredEntities: ['doom_armored_doom'],
      requiredProps: ['iron_throne', 'callout_doctor_doom'],
      requiredAction: 'Reveal armored Doctor Doom in green cloak and cold steel mask with doctor doom callout.',
      forbiddenDetails: ['black_callout_ink'],
    },
  });

  // S3: Rule-of-Three #1 — Armies of Iron Robots
  ledger.registerActiveProp('iron_robots');
  shots.push({
    id: 'S3',
    archetype: 'T1',
    spokenClause: 'He commands armies of iron robots,',
    sync: { startAnchorId: 's3_start', cutRule: 'CUT_STD', transitionIn: 'hard_cut' },
    stage: {
      setId: 'office_council',
      state: 'throne_chamber',
      cameraPreset: 'wide_council',
      cameraMotion: { type: 'push_in', amount: 0.06, easing: 'easeOutQuad' },
    },
    actors: [
      {
        characterId: 'doom',
        variant: 'armored_doom',
        slot: 'actor_left',
        facing: 'right',
        initialPose: {
          eyes: 'angry_squint',
          brows: 'angry',
          mouth: 'frown',
          armL: 'rest',
          armR: 'point',
          lookTarget: 'right',
        },
        initialCarryProp: 'none',
        actions: [],
      },
    ],
    shotProps: [
      {
        id: 'S3_iron_robots',
        propId: 'iron_robots',
        slot: 'actor_right',
        posOverride: [1.35, 0.88, -0.15],
        scale: 1.05,
        initiallyVisible: false,
        rimGlow: true,
        rimColorHex: '#50FF9E',
        behaviors: [
          { type: 'appear', triggerAnchorId: 's3_robots', offsetMs: 0, durationMs: 220 },
          { type: 'glint', triggerAnchorId: 's3_robots', offsetMs: 180, durationMs: 360 },
        ],
      },
      {
        id: 'S3_iron_throne_bg',
        propId: 'iron_throne',
        slot: 'wall_focus',
        posOverride: [-1.45, 1.12, -1.25],
        scale: 0.9,
        initiallyVisible: true,
        rimGlow: true,
        rimColorHex: '#9EBCD8',
        behaviors: [],
      },
    ],
    vfx: [],
    audio: {
      sfx: [{ id: 'metal_clink', triggerAnchorId: 's3_robots', offsetMs: 0, gainDb: -11 }],
      zeroSfxVacuum: false,
    },
    worldStateAfter: ledger.snapshot('S3'),
    literalChecklist: {
      requiredEntities: ['doom_armored_doom'],
      requiredProps: ['iron_robots', 'iron_throne'],
      requiredAction: 'Doctor Doom commands armies of metallic iron robots.',
      forbiddenDetails: ['unrelated_filler_props'],
    },
  });

  // S4: Rule-of-Three #2 — Bends Ancient Magic (emerald magic_palm)
  shots.push({
    id: 'S4',
    archetype: 'T2',
    spokenClause: 'bends ancient magic,',
    sync: { startAnchorId: 's4_start', cutRule: 'CUT_STD', transitionIn: 'hard_cut' },
    stage: {
      setId: 'office_council',
      state: 'throne_chamber',
      cameraPreset: 'table_two_shot',
      cameraMotion: {
        type: 'axial_punch',
        amount: 0.05,
        easing: 'easeOutQuad',
        punchTriggerAnchorId: 's4_magic',
        punchScale: 1.12,
      },
    },
    actors: [
      {
        characterId: 'doom',
        variant: 'armored_doom',
        slot: 'actor_center',
        facing: 'front',
        initialPose: {
          eyes: 'angry_squint',
          brows: 'angry',
          mouth: 'frown',
          armL: 'magic_palm',
          armR: 'magic_palm',
          lookTarget: 'camera',
        },
        initialCarryProp: 'none',
        actions: [],
      },
    ],
    shotProps: [],
    vfx: [
      {
        id: 'S4_emerald_flare',
        preset: 'emerald_flare',
        triggerAnchorId: 's4_magic',
        offsetMs: 0,
        durationMs: 950,
        colorHex: '#38F288',
        pos: [0.55, 1.15, 0.25],
        scale: 1.15,
      },
      {
        id: 'S4_lightning_arc',
        preset: 'lightning_arc',
        triggerAnchorId: 's4_magic',
        offsetMs: 40,
        durationMs: 750,
        colorHex: '#38F288',
        pos: [0.0, 1.22, 0.28],
        scale: 1.1,
      },
    ],
    audio: {
      sfx: [{ id: 'emerald_blast', triggerAnchorId: 's4_magic', offsetMs: 0, gainDb: -14 }],
      zeroSfxVacuum: false,
    },
    worldStateAfter: ledger.snapshot('S4'),
    literalChecklist: {
      requiredEntities: ['doom_armored_doom'],
      requiredProps: ['emerald_flare', 'lightning_arc'],
      requiredAction: 'Doctor Doom bends ancient emerald magic from his gauntleted palms.',
      forbiddenDetails: ['unrelated_filler_props'],
    },
  });

  // S5: Rule-of-Three #3 — Kingdom Crown/Banner (with point_up!)
  ledger.registerActiveProp('kingdom_crown_banner');
  shots.push({
    id: 'S5',
    archetype: 'T1',
    spokenClause: 'and rules an entire kingdom without mercy.',
    sync: { startAnchorId: 's5_start', cutRule: 'CUT_STD', transitionIn: 'hard_cut' },
    stage: {
      setId: 'office_council',
      state: 'throne_chamber',
      cameraPreset: 'wide_council',
      cameraMotion: { type: 'push_in', amount: 0.06, easing: 'easeOutQuad' },
    },
    actors: [
      {
        characterId: 'doom',
        variant: 'armored_doom',
        slot: 'actor_left',
        facing: 'right',
        initialPose: {
          eyes: 'angry_squint',
          brows: 'angry',
          mouth: 'frown',
          armL: 'rest',
          armR: 'point_up',
          lookTarget: 'right',
        },
        initialCarryProp: 'none',
        actions: [],
      },
    ],
    shotProps: [
      {
        id: 'S5_kingdom_banner',
        propId: 'kingdom_crown_banner',
        slot: 'wall_focus',
        posOverride: [1.15, 1.75, -0.85],
        scale: 1.05,
        initiallyVisible: false,
        rimGlow: true,
        rimColorHex: '#FFE08A',
        behaviors: [
          { type: 'appear', triggerAnchorId: 's5_kingdom', offsetMs: 0, durationMs: 220 },
          { type: 'glint', triggerAnchorId: 's5_kingdom', offsetMs: 220, durationMs: 360 },
        ],
      },
      {
        id: 'S5_iron_throne',
        propId: 'iron_throne',
        slot: 'actor_left',
        posOverride: [-1.4, 1.12, -1.2],
        scale: 0.9,
        initiallyVisible: true,
        rimGlow: true,
        rimColorHex: '#A6C4E0',
        behaviors: [],
      },
    ],
    vfx: [],
    audio: {
      sfx: [{ id: 'cloth_whoosh', triggerAnchorId: 's5_kingdom', offsetMs: 0, gainDb: -14 }],
      zeroSfxVacuum: false,
    },
    worldStateAfter: ledger.snapshot('S5'),
    literalChecklist: {
      requiredEntities: ['doom_armored_doom'],
      requiredProps: ['kingdom_crown_banner', 'iron_throne'],
      requiredAction: 'Doctor Doom points up toward the royal kingdom crown banner he rules without mercy.',
      forbiddenDetails: ['unrelated_filler_props'],
    },
  });

  // S6: Pastel mind_space — 6f Dream Dissolve + 1f Finger-Snap Scar-Heal Flash!
  ledger.setTimeOfDay('timeless');
  ledger.setActiveSet('mind_space');
  ledger.enterActorInSet('doom', 'mind_space');
  ledger.addFlag('healed');
  shots.push({
    id: 'S6',
    archetype: 'T5',
    spokenClause: 'With a single snap of his fingers, he could erase the hideous scar beneath that mask.',
    sync: { startAnchorId: 's6_start', cutRule: 'CUT_LEAD', transitionIn: 'dissolve_6f' },
    stage: {
      setId: 'mind_space',
      state: 'lavender_dream',
      cameraPreset: 'mcu_mind',
      cameraMotion: { type: 'push_in', amount: 0.06, easing: 'easeOutQuad' },
    },
    actors: [
      {
        characterId: 'doom',
        variant: 'unmasked_scarred',
        slot: 'actor_center',
        facing: 'front',
        initialPose: {
          eyes: 'half_lidded',
          brows: 'sad',
          mouth: 'frown',
          armL: 'rest',
          armR: 'raised',
          lookTarget: 'camera',
        },
        initialCarryProp: 'none',
        actions: [
          {
            triggerAnchorId: 's6_snap',
            offsetMs: 0,
            patchPose: { armR: 'magic_palm', eyes: 'normal', brows: 'raised' },
          },
          {
            triggerAnchorId: 's6_erase',
            offsetMs: 34,
            swapVariant: 'healed_fantasy',
            patchPose: { eyes: 'normal', brows: 'neutral', mouth: 'smile', armR: 'rest', armL: 'rest' },
          },
        ],
      },
    ],
    shotProps: [],
    vfx: [
      {
        id: 'S6_snap_flare',
        preset: 'emerald_flare',
        triggerAnchorId: 's6_snap',
        offsetMs: 0,
        durationMs: 420,
        colorHex: '#B98CFF',
        pos: [0.48, 1.25, 0.25],
        scale: 0.9,
      },
      {
        id: 'S6_heal_flash_1f',
        preset: 'flash_1f',
        triggerAnchorId: 's6_erase',
        offsetMs: 0,
        durationMs: 34,
        colorHex: '#FFFFFF',
        slot: 'actor_center',
        scale: 1,
      },
    ],
    audio: {
      musicCue: { mood: 'M1', trackId: 'm1_lavender_dream', transition: 'crossfade', fadeMs: 280, gainDb: -18 },
      sfx: [
        { id: 'ui_pop', triggerAnchorId: 's6_snap', offsetMs: 0, gainDb: -10 },
        { id: 'metal_clink', triggerAnchorId: 's6_erase', offsetMs: 0, gainDb: -14 },
      ],
      zeroSfxVacuum: false,
    },
    worldStateAfter: ledger.snapshot('S6'),
    literalChecklist: {
      requiredEntities: ['doom_healed_fantasy'],
      requiredProps: ['memory_rings', 'emerald_flare'],
      requiredAction: 'Pastel dream dissolve where Doom snaps his fingers and 1-frame flashes his scar healed.',
      forbiddenDetails: ['unrelated_filler_props'],
    },
  });

  // S7: 0f Music Hard-Drop Rug-Pull — "But he won't."
  ledger.setTimeOfDay('night');
  ledger.setActiveSet('office_council');
  ledger.enterActorInSet('doom', 'office_council');
  ledger.addFlag('costume_change');
  shots.push({
    id: 'S7',
    archetype: 'T2',
    spokenClause: "But he won't.",
    sync: { startAnchorId: 's7_start', cutRule: 'EXACT', transitionIn: 'hard_cut' },
    stage: {
      setId: 'office_council',
      state: 'throne_chamber',
      cameraPreset: 'desk_focus',
      cameraMotion: { type: 'static', amount: 0, easing: 'linear' },
    },
    actors: [
      {
        characterId: 'doom',
        variant: 'armored_doom',
        slot: 'actor_center',
        pos: [0.0, 0.08, -0.15],
        facing: 'front',
        initialPose: {
          eyes: 'angry_squint',
          brows: 'angry',
          mouth: 'frown',
          armL: 'cross',
          armR: 'cross',
          headTiltDeg: -3,
          lookTarget: 'camera',
        },
        initialCarryProp: 'none',
        actions: [],
      },
    ],
    shotProps: [
      {
        id: 'S7_iron_throne',
        propId: 'iron_throne',
        slot: 'actor_center',
        posOverride: [0.0, 1.15, -0.78],
        scale: 1.05,
        initiallyVisible: true,
        rimGlow: true,
        rimColorHex: '#9AB8D6',
        behaviors: [],
      },
    ],
    vfx: [],
    audio: {
      musicCue: { mood: 'SILENCE', trackId: 'silence_hard_drop', transition: 'hard_drop', fadeMs: 15, gainDb: -60 },
      sfx: [],
      zeroSfxVacuum: true,
    },
    worldStateAfter: ledger.snapshot('S7'),
    literalChecklist: {
      requiredEntities: ['doom_armored_doom'],
      requiredProps: ['iron_throne'],
      requiredAction: 'Cold hard-cut rug-pull back to steel-masked Doom with 0f music hard-drop silence.',
      forbiddenDetails: ['unrelated_filler_props'],
    },
  });

  // S8: Snowy outdoor_terrain — Latveria Establishing + LATVERIA Diegetic Sign
  ledger.setTimeOfDay('night');
  ledger.setActiveSet('outdoor_terrain');
  ledger.setPresentActors([], 'outdoor_terrain');
  ledger.addFlag('flashback');
  ledger.registerActiveProp('freezing_tent');
  shots.push({
    id: 'S8',
    archetype: 'T1',
    spokenClause: 'To understand why, you have to go back to a snowy mountain camp in Latveria.',
    sync: { startAnchorId: 's8_start', cutRule: 'CUT_PRELAP', transitionIn: 'hard_cut' },
    stage: {
      setId: 'outdoor_terrain',
      state: 'snow_mountain',
      cameraPreset: 'wide_ridge',
      cameraMotion: { type: 'dolly', amount: 0.05, dollyDelta: [0.35, 0.02, -0.35], easing: 'linear' },
    },
    actors: [],
    shotProps: [
      {
        id: 'S8_freezing_tent',
        propId: 'freezing_tent',
        slot: 'floor_front',
        posOverride: [0.45, 0.72, 0.25],
        scale: 1.0,
        initiallyVisible: true,
        emissiveHex: '#FFAE52',
        rimGlow: true,
        rimColorHex: '#FFAE52',
        behaviors: [],
      },
    ],
    vfx: [],
    overlay: {
      kind: 'diegetic_sign',
      style: 'street_sign',
      title: 'LATVERIA',
      subtitle: 'SNOWY MOUNTAIN CAMP',
      position: 'top_left',
      triggerAnchorId: 's8_latveria',
      offsetMs: 0,
    },
    audio: {
      musicCue: { mood: 'M2', trackId: 'm2_latveria_winter', transition: 'start', fadeMs: 260, gainDb: -19 },
      sfx: [{ id: 'ui_pop', triggerAnchorId: 's8_latveria', offsetMs: 0, gainDb: -15 }],
      zeroSfxVacuum: false,
    },
    worldStateAfter: ledger.snapshot('S8'),
    literalChecklist: {
      requiredEntities: ['stage_outdoor_terrain'],
      requiredProps: ['freezing_tent', 'diegetic_sign_latveria', 'snow'],
      requiredAction: 'Establish snowy Latverian mountain camp with LATVERIA diegetic sign.',
      forbiddenDetails: ['unrelated_filler_props'],
    },
  });

  // S9: Distant Stone Castle vs. Freezing Tent + Campfire (with point_up toward castle!)
  ledger.ensureCharacter('doom', 'boy_victor', 'outdoor_terrain');
  ledger.enterActorInSet('doom', 'outdoor_terrain');
  ledger.registerActiveProp('stone_castle');
  shots.push({
    id: 'S9',
    archetype: 'T1',
    spokenClause: 'Victor von Doom was not born in a castle. He was born in a freezing tent.',
    sync: { startAnchorId: 's9_start', cutRule: 'CUT_STD', transitionIn: 'hard_cut' },
    stage: {
      setId: 'outdoor_terrain',
      state: 'snow_mountain',
      cameraPreset: 'wide_ridge',
      cameraMotion: { type: 'push_in', amount: 0.05, easing: 'easeOutQuad' },
    },
    actors: [
      {
        characterId: 'doom',
        variant: 'boy_victor',
        slot: 'actor_left',
        facing: 'right',
        initialPose: {
          eyes: 'normal',
          brows: 'worried',
          mouth: 'neutral',
          armL: 'rest',
          armR: 'point_up',
          lookTarget: 'right',
        },
        initialCarryProp: 'none',
        actions: [
          {
            triggerAnchorId: 's9_tent',
            offsetMs: 0,
            patchPose: { armL: 'cross', armR: 'cross', brows: 'sad', mouth: 'frown', lookTarget: 'prop' },
          },
        ],
      },
    ],
    shotProps: [
      {
        id: 'S9_stone_castle',
        propId: 'stone_castle',
        slot: 'wall_focus',
        posOverride: [-1.15, 1.92, -1.65],
        scale: 0.92,
        initiallyVisible: true,
        rimGlow: true,
        rimColorHex: '#C8DEFF',
        behaviors: [{ type: 'glint', triggerAnchorId: 's9_castle', offsetMs: 0, durationMs: 360 }],
      },
      {
        id: 'S9_freezing_tent',
        propId: 'freezing_tent',
        slot: 'floor_front',
        posOverride: [1.05, 0.72, 0.25],
        scale: 1.0,
        initiallyVisible: false,
        emissiveHex: '#FFAF54',
        rimGlow: true,
        rimColorHex: '#FFAF54',
        behaviors: [{ type: 'appear', triggerAnchorId: 's9_tent', offsetMs: 0, durationMs: 240 }],
      },
    ],
    vfx: [],
    audio: {
      sfx: [{ id: 'cloth_whoosh', triggerAnchorId: 's9_tent', offsetMs: 0, gainDb: -15 }],
      zeroSfxVacuum: false,
    },
    worldStateAfter: ledger.snapshot('S9'),
    literalChecklist: {
      requiredEntities: ['doom_boy_victor'],
      requiredProps: ['stone_castle', 'freezing_tent'],
      requiredAction: 'Contrast distant stone castle with the freezing tent and campfire where Victor was born.',
      forbiddenDetails: ['unrelated_filler_props'],
    },
  });

  // S10: Werner Walk-Hop Carrying wooden_medicine_box + "werner" Callout (boy Victor persists in camp!)
  ledger.ensureCharacter('werner', 'healer', 'outdoor_terrain');
  ledger.enterActorInSet('werner', 'outdoor_terrain');
  ledger.grantPropToCharacter('werner', 'wooden_medicine_box');
  shots.push({
    id: 'S10',
    archetype: 'T3',
    spokenClause: 'His father, Werner, was a gentle healer who carried nothing but a wooden medicine box.',
    sync: { startAnchorId: 's10_start', cutRule: 'CUT_STD', transitionIn: 'hard_cut' },
    stage: {
      setId: 'outdoor_terrain',
      state: 'snow_mountain',
      cameraPreset: 'ridge_two_shot',
      cameraMotion: { type: 'push_in', amount: 0.05, easing: 'easeOutQuad' },
    },
    actors: [
      {
        characterId: 'werner',
        variant: 'healer',
        slot: 'actor_center',
        facing: 'front',
        initialPose: {
          eyes: 'normal',
          brows: 'neutral',
          mouth: 'smile',
          armL: 'rest',
          armR: 'hold_box',
          lookTarget: 'camera',
        },
        initialCarryProp: 'none',
        walkOnEntry: { fromSlot: 'actor_left', toSlot: 'actor_center', durationMs: 1150 },
        actions: [],
      },
      {
        characterId: 'doom',
        variant: 'boy_victor',
        slot: 'actor_right',
        facing: 'left',
        initialPose: {
          eyes: 'normal',
          brows: 'neutral',
          mouth: 'smile',
          armL: 'rest',
          armR: 'rest',
          lookTarget: 'left',
        },
        initialCarryProp: 'none',
        actions: [],
      },
    ],
    shotProps: [
      {
        id: 'S10_medicine_box',
        propId: 'wooden_medicine_box',
        slot: 'hand_prop_R',
        attachActorId: 'werner',
        scale: 1.0,
        initiallyVisible: true,
        rimGlow: true,
        rimColorHex: '#FFE4B0',
        behaviors: [{ type: 'glint', triggerAnchorId: 's10_box', offsetMs: 0, durationMs: 380 }],
      },
    ],
    vfx: [],
    overlay: {
      kind: 'intro_callout',
      targetActorId: 'werner',
      text: 'werner',
      side: 'left',
      theme: 'auto',
      triggerAnchorId: 's10_werner',
      offsetMs: 0,
    },
    audio: {
      sfx: [
        { id: 'cloth_whoosh', triggerAnchorId: 's10_start', offsetMs: 100, gainDb: -16 },
        { id: 'ui_pop', triggerAnchorId: 's10_werner', offsetMs: 0, gainDb: -13 },
      ],
      zeroSfxVacuum: false,
    },
    worldStateAfter: ledger.snapshot('S10'),
    literalChecklist: {
      requiredEntities: ['werner_healer', 'doom_boy_victor'],
      requiredProps: ['wooden_medicine_box', 'callout_werner'],
      requiredAction: 'Werner walk-hops into camp carrying a wooden medicine box with werner callout.',
      forbiddenDetails: ['black_callout_ink'],
    },
  });

  // S11: Cynthia Introduction + Crimson Demon Sigil (boy Victor persists!)
  ledger.exitActorFromSet('werner', 'outdoor_terrain');
  ledger.ensureCharacter('cynthia', 'mystic', 'outdoor_terrain');
  ledger.enterActorInSet('cynthia', 'outdoor_terrain');
  ledger.registerActiveProp('crimson_demon_sigil');
  shots.push({
    id: 'S11',
    archetype: 'T3',
    spokenClause: 'His mother, Cynthia, was not gentle—she struck a dark bargain with a demon,',
    sync: { startAnchorId: 's11_start', cutRule: 'CUT_STD', transitionIn: 'hard_cut' },
    stage: {
      setId: 'outdoor_terrain',
      state: 'snow_mountain',
      cameraPreset: 'ridge_two_shot',
      cameraMotion: { type: 'push_in', amount: 0.06, easing: 'easeOutQuad' },
    },
    actors: [
      {
        characterId: 'cynthia',
        variant: 'mystic',
        slot: 'actor_center',
        pos: [-0.35, 0, 0.1],
        facing: 'right',
        initialPose: {
          eyes: 'angry_squint',
          brows: 'angry',
          mouth: 'frown',
          armL: 'rest',
          armR: 'rest',
          lookTarget: 'camera',
        },
        initialCarryProp: 'none',
        actions: [
          {
            triggerAnchorId: 's11_demon',
            offsetMs: 0,
            patchPose: { armL: 'raised', armR: 'raised', mouth: 'gritted', lookTarget: 'prop' },
          },
        ],
      },
      {
        characterId: 'doom',
        variant: 'boy_victor',
        slot: 'actor_right',
        facing: 'left',
        initialPose: {
          eyes: 'wide',
          brows: 'worried',
          mouth: 'frown',
          armL: 'rest',
          armR: 'rest',
          lookTarget: 'left',
        },
        initialCarryProp: 'none',
        actions: [],
      },
    ],
    shotProps: [
      {
        id: 'S11_demon_sigil',
        propId: 'crimson_demon_sigil',
        slot: 'wall_focus',
        posOverride: [0.65, 2.02, -1.05],
        scale: 1.0,
        initiallyVisible: false,
        emissiveHex: '#FF453A',
        rimGlow: true,
        rimColorHex: '#FF453A',
        behaviors: [
          { type: 'appear', triggerAnchorId: 's11_demon', offsetMs: 0, durationMs: 240 },
          { type: 'levitate', triggerAnchorId: 's11_demon', offsetMs: 120, durationMs: 900 },
        ],
      },
    ],
    vfx: [
      {
        id: 'S11_crimson_flare',
        preset: 'emerald_flare',
        triggerAnchorId: 's11_demon',
        offsetMs: 0,
        durationMs: 900,
        colorHex: '#FF453A',
        pos: [0.65, 2.02, -0.85],
        scale: 1.15,
      },
    ],
    overlay: {
      kind: 'intro_callout',
      targetActorId: 'cynthia',
      text: 'cynthia',
      side: 'left',
      theme: 'auto',
      triggerAnchorId: 's11_cynthia',
      offsetMs: 0,
    },
    audio: {
      musicCue: { mood: 'M4', trackId: 'm4_demon_bargain', transition: 'crossfade', fadeMs: 260, gainDb: -18 },
      sfx: [{ id: 'ui_pop', triggerAnchorId: 's11_cynthia', offsetMs: 0, gainDb: -13 }],
      zeroSfxVacuum: false,
    },
    worldStateAfter: ledger.snapshot('S11'),
    literalChecklist: {
      requiredEntities: ['cynthia_mystic', 'doom_boy_victor'],
      requiredProps: ['crimson_demon_sigil', 'callout_cynthia'],
      requiredAction: 'Introduce Cynthia with callout and summon glowing crimson demon sigil.',
      forbiddenDetails: ['black_callout_ink'],
    },
  });

  // S12: Hellfire + Visible Billowing Smoke Burst VFX (Cynthia & boy Victor persist!)
  shots.push({
    id: 'S12',
    archetype: 'T6',
    spokenClause: 'and hellfire took her soul before Victor could stop it.',
    sync: { startAnchorId: 's12_start', cutRule: 'CUT_STD', transitionIn: 'hard_cut' },
    stage: {
      setId: 'outdoor_terrain',
      state: 'snow_mountain',
      cameraPreset: 'wide_ridge',
      cameraMotion: {
        type: 'shake',
        amount: 0.06,
        easing: 'dampedShake',
        shakeTriggerAnchorId: 's12_hellfire',
        shakeDurationMs: 520,
        shakeIntensity: 0.25,
      },
    },
    actors: [
      {
        characterId: 'cynthia',
        variant: 'mystic',
        slot: 'actor_left',
        facing: 'front',
        initialPose: {
          eyes: 'wide',
          brows: 'worried',
          mouth: 'open_gasp',
          armL: 'raised',
          armR: 'raised',
          lookTarget: 'camera',
        },
        initialCarryProp: 'none',
        actions: [],
      },
      {
        characterId: 'doom',
        variant: 'boy_victor',
        slot: 'actor_right',
        facing: 'left',
        initialPose: {
          eyes: 'wide',
          brows: 'worried',
          mouth: 'shout',
          armL: 'raised',
          armR: 'raised',
          lookTarget: 'left',
        },
        initialCarryProp: 'none',
        actions: [],
      },
    ],
    shotProps: [
      {
        id: 'S12_demon_sigil',
        propId: 'crimson_demon_sigil',
        slot: 'actor_left',
        posOverride: [-1.25, 1.55, -0.55],
        scale: 1.15,
        initiallyVisible: true,
        emissiveHex: '#FF453A',
        rimGlow: true,
        rimColorHex: '#FF453A',
        behaviors: [],
      },
    ],
    vfx: [
      {
        id: 'S12_hellfire_flash',
        preset: 'flash_1f',
        triggerAnchorId: 's12_hellfire',
        offsetMs: 0,
        durationMs: 34,
        colorHex: '#FFAA70',
        slot: 'actor_left',
        scale: 1,
      },
      {
        id: 'S12_hellfire_starburst',
        preset: 'starburst',
        triggerAnchorId: 's12_hellfire',
        offsetMs: 0,
        durationMs: 380,
        colorHex: '#FF4824',
        slot: 'actor_left',
        scale: 0.88,
      },
      {
        id: 'S12_hellfire_smoke',
        preset: 'smoke_dust_burst',
        triggerAnchorId: 's12_hellfire',
        offsetMs: 34,
        durationMs: 2900,
        colorHex: '#FF5E2B',
        pos: [-1.15, 1.05, -0.15],
        scale: 0.95,
      },
    ],
    audio: {
      sfx: [{ id: 'emerald_blast', triggerAnchorId: 's12_hellfire', offsetMs: 0, gainDb: -10 }],
      zeroSfxVacuum: false,
    },
    worldStateAfter: ledger.snapshot('S12'),
    literalChecklist: {
      requiredEntities: ['cynthia_mystic', 'doom_boy_victor'],
      requiredProps: ['crimson_demon_sigil', 'smoke_burst', 'starburst'],
      requiredAction: 'Hellfire starburst and billowing fiery smoke burst engulf Cynthia as young Victor tries to stop it.',
      forbiddenDetails: ['unrelated_filler_props'],
    },
  });

  // S13: university_dorm_lab — Young Student Victor Sketching Impossible Machine at Workbench
  ledger.setTimeOfDay('day');
  ledger.setActiveSet('university_dorm_lab');
  ledger.setPresentActors(['doom'], 'university_dorm_lab');
  ledger.addFlag('time_skip');
  shots.push({
    id: 'S13',
    archetype: 'T1',
    spokenClause: 'Years later in an American university lab, Victor sketched an impossible machine to bring her back.',
    sync: { startAnchorId: 's13_start', cutRule: 'CUT_PRELAP', transitionIn: 'hard_cut' },
    stage: {
      setId: 'university_dorm_lab',
      state: 'study_day',
      cameraPreset: 'mcu_victor_desk',
      cameraMotion: { type: 'push_in', amount: 0.06, easing: 'easeOutQuad' },
      headsetGlintAnchorId: 's13_machine',
    },
    actors: [
      {
        characterId: 'doom',
        variant: 'student',
        slot: 'actor_right',
        pos: [0.22, 0, -0.35],
        facing: 'right',
        initialPose: {
          eyes: 'half_lidded',
          brows: 'angry',
          mouth: 'neutral',
          armL: 'chin',
          armR: 'point',
          lookTarget: 'prop',
        },
        initialCarryProp: 'none',
        actions: [
          {
            triggerAnchorId: 's13_machine',
            offsetMs: 0,
            patchPose: { armR: 'raised', brows: 'raised', eyes: 'normal', lookTarget: 'prop' },
          },
        ],
      },
    ],
    shotProps: [],
    vfx: [],
    audio: {
      musicCue: { mood: 'M3', trackId: 'm3_university_lab', transition: 'crossfade', fadeMs: 300, gainDb: -19 },
      sfx: [{ id: 'pen_scratch', triggerAnchorId: 's13_machine', offsetMs: 0, gainDb: -12 }],
      zeroSfxVacuum: false,
    },
    worldStateAfter: ledger.snapshot('S13'),
    literalChecklist: {
      requiredEntities: ['doom_student'],
      requiredProps: ['mahogany_workbench', 'brass_headset'],
      requiredAction: 'Young student Victor sketches his impossible machine at the university lab workbench.',
      forbiddenDetails: ['scar_overlay'],
    },
  });

  // S14: 2D doc_2d_stage — Blueprint Math Error Red-Pen Circles
  shots.push({
    id: 'S14',
    archetype: 'T4',
    spokenClause: 'One miscalculation on his blueprint',
    sync: { startAnchorId: 's14_start', cutRule: 'CUT_LEAD', transitionIn: 'hard_cut' },
    stage: {
      setId: 'doc_2d_stage',
      state: 'parchment_light',
      cameraPreset: 'flat_doc',
    },
    actors: [],
    shotProps: [],
    vfx: [],
    overlay: {
      kind: 'kinetic_doc',
      template: 'parchment',
      data: {
        title: 'portal blueprint',
        circleAnchors: ['s14_c1', 's14_c2', 's14_c3'],
        punchInDelayMs: 140,
        punchInScale: 1.16,
      },
    },
    audio: {
      sfx: [
        { id: 'pen_scratch', triggerAnchorId: 's14_c1', offsetMs: 0, gainDb: -11 },
        { id: 'pen_scratch', triggerAnchorId: 's14_c2', offsetMs: 0, gainDb: -11 },
        { id: 'pen_scratch', triggerAnchorId: 's14_c3', offsetMs: 0, gainDb: -11 },
      ],
      zeroSfxVacuum: false,
    },
    worldStateAfter: ledger.snapshot('S14'),
    literalChecklist: {
      requiredEntities: ['parchment_equations'],
      requiredProps: ['machine_notes', 'red_circles'],
      requiredAction: 'Red-pen SVG circles highlight the fatal miscalculation on Victor’s blueprint.',
      forbiddenDetails: ['puppet_actors'],
    },
  });

  // S15: Lab Detonation Flash + 1f student -> singed_scarred Swap + Billowing Smoke Burst
  ledger.setTimeOfDay('night');
  ledger.setActiveSet('university_dorm_lab');
  ledger.applyCharacterInjury('doom', 'singed_scarred', 'lab_explosion_face_scar');
  shots.push({
    id: 'S15',
    archetype: 'T6',
    spokenClause: 'blew the lab apart, scarred his face,',
    sync: { startAnchorId: 's15_start', cutRule: 'EXACT', transitionIn: 'hard_cut' },
    stage: {
      setId: 'university_dorm_lab',
      state: 'surge_night',
      cameraPreset: 'two_shot_warn',
      cameraMotion: {
        type: 'shake',
        amount: 0.06,
        easing: 'dampedShake',
        shakeTriggerAnchorId: 's15_blew',
        shakeDurationMs: 520,
        shakeIntensity: 0.26,
      },
      emeraldSurgeAnchorId: 's15_blew',
    },
    actors: [
      {
        characterId: 'doom',
        variant: 'student',
        slot: 'actor_center',
        facing: 'front',
        initialPose: {
          eyes: 'wide',
          brows: 'worried',
          mouth: 'open_gasp',
          armL: 'raised',
          armR: 'raised',
          lookTarget: 'camera',
        },
        initialCarryProp: 'none',
        actions: [
          {
            triggerAnchorId: 's15_blew',
            offsetMs: 34,
            swapVariant: 'singed_scarred',
            patchPose: {
              eyes: 'wide',
              brows: 'worried',
              mouth: 'open_gasp',
              armL: 'raised',
              armR: 'raised',
              headTiltDeg: -6,
            },
          },
        ],
      },
    ],
    shotProps: [],
    vfx: [
      {
        id: 'S15_detonation_flash',
        preset: 'flash_1f',
        triggerAnchorId: 's15_blew',
        offsetMs: 0,
        durationMs: 34,
        colorHex: '#FFFFFF',
        slot: 'actor_center',
        scale: 1,
      },
      {
        id: 'S15_detonation_starburst',
        preset: 'starburst',
        triggerAnchorId: 's15_blew',
        offsetMs: 0,
        durationMs: 340,
        colorHex: '#38D878',
        slot: 'actor_center',
        scale: 1.05,
      },
      {
        id: 'S15_detonation_lightning',
        preset: 'lightning_arc',
        triggerAnchorId: 's15_blew',
        offsetMs: 34,
        durationMs: 700,
        colorHex: '#38D878',
        pos: [0.35, 1.35, 0.2],
        scale: 1.15,
      },
      {
        id: 'S15_detonation_smoke',
        preset: 'smoke_dust_burst',
        triggerAnchorId: 's15_blew',
        offsetMs: 34,
        durationMs: 2200,
        colorHex: '#DCE3E8',
        pos: [1.05, 1.12, -0.35],
        scale: 0.88,
      },
    ],
    audio: {
      musicCue: { mood: 'M4', trackId: 'm4_lab_catastrophe', transition: 'crossfade', fadeMs: 200, gainDb: -18 },
      sfx: [{ id: 'emerald_blast', triggerAnchorId: 's15_blew', offsetMs: 0, gainDb: -8 }],
      zeroSfxVacuum: false,
    },
    worldStateAfter: ledger.snapshot('S15'),
    literalChecklist: {
      requiredEntities: ['doom_singed_scarred'],
      requiredProps: ['starburst', 'smoke_burst', 'lightning_arc'],
      requiredAction: 'Lab detonates in flash + starburst + billowing smoke and 1-frame swaps Victor to singed_scarred.',
      forbiddenDetails: ['unrelated_filler_props'],
    },
  });

  // S16: 2D doc_2d_stage — Crimson EXPELLED Rubber Stamp Slam
  shots.push({
    id: 'S16',
    archetype: 'T4',
    spokenClause: 'and got him stamped expelled.',
    sync: { startAnchorId: 's16_start', cutRule: 'CUT_LEAD', transitionIn: 'hard_cut' },
    stage: {
      setId: 'doc_2d_stage',
      state: 'diploma_light',
      cameraPreset: 'flat_doc',
    },
    actors: [],
    shotProps: [],
    vfx: [],
    overlay: {
      kind: 'kinetic_doc',
      template: 'diploma',
      data: {
        institution: 'EMPIRE STATE UNIVERSITY',
        degreeTop: 'DOCTOR',
        degreeBottom: 'OF SCIENCE',
        recipient: 'Victor von Doom',
        deanSignature: 'H. Albrecht',
        stampText: 'EXPELLED',
        stampAngleDeg: -7,
        stampAnchorId: 's16_expelled',
      },
    },
    audio: {
      sfx: [{ id: 'stamp_thunk', triggerAnchorId: 's16_expelled', offsetMs: 0, gainDb: -9 }],
      zeroSfxVacuum: false,
    },
    worldStateAfter: ledger.snapshot('S16'),
    literalChecklist: {
      requiredEntities: ['diploma_document'],
      requiredProps: ['diploma', 'expelled_stamp'],
      requiredAction: 'Wooden rubber stamp slams crimson EXPELLED onto Victor von Doom’s diploma.',
      forbiddenDetails: ['puppet_actors'],
    },
  });

  // S17: street_exterior — Scarred Victor Marching Home
  ledger.setTimeOfDay('dusk');
  ledger.setActiveSet('street_exterior');
  ledger.enterActorInSet('doom', 'street_exterior');
  shots.push({
    id: 'S17',
    archetype: 'T1',
    spokenClause: 'So he marched home,',
    sync: { startAnchorId: 's17_start', cutRule: 'CUT_PRELAP', transitionIn: 'hard_cut' },
    stage: {
      setId: 'street_exterior',
      state: 'dusk_amber',
      cameraPreset: 'wide_street',
      cameraMotion: { type: 'dolly', amount: 0.05, dollyDelta: [0.35, 0.0, -0.25], easing: 'linear' },
    },
    actors: [
      {
        characterId: 'doom',
        variant: 'singed_scarred',
        slot: 'actor_center',
        facing: 'right',
        initialPose: {
          eyes: 'angry_squint',
          brows: 'angry',
          mouth: 'gritted',
          armL: 'rest',
          armR: 'raised',
          lookTarget: 'right',
        },
        initialCarryProp: 'none',
        walkOnEntry: { fromSlot: 'actor_left', toSlot: 'actor_center', durationMs: 950 },
        actions: [],
      },
    ],
    shotProps: [],
    vfx: [],
    audio: {
      sfx: [{ id: 'cloth_whoosh', triggerAnchorId: 's17_marched', offsetMs: 0, gainDb: -15 }],
      zeroSfxVacuum: false,
    },
    worldStateAfter: ledger.snapshot('S17'),
    literalChecklist: {
      requiredEntities: ['doom_singed_scarred'],
      requiredProps: ['cobblestones', 'streetlamp'],
      requiredAction: 'Scarred Victor marches home down the dusk cobblestone street with grim resolve.',
      forbiddenDetails: ['unscarred_doom'],
    },
  });

  // S18: street_exterior — Conquered Country + DOOMSTADT Diegetic Banner & Sign (with point_up!)
  ledger.setTimeOfDay('night');
  ledger.registerActiveProp('doomstadt_banner');
  shots.push({
    id: 'S18',
    archetype: 'T1',
    spokenClause: 'conquered his own country, renamed the capital Doomstadt,',
    sync: { startAnchorId: 's18_start', cutRule: 'CUT_STD', transitionIn: 'hard_cut' },
    stage: {
      setId: 'street_exterior',
      state: 'midnight_rain',
      cameraPreset: 'two_shot_street',
      cameraMotion: { type: 'push_in', amount: 0.06, easing: 'easeOutQuad' },
    },
    actors: [
      {
        characterId: 'doom',
        variant: 'singed_scarred',
        slot: 'actor_left',
        facing: 'right',
        initialPose: {
          eyes: 'angry_squint',
          brows: 'angry',
          mouth: 'gritted',
          armL: 'rest',
          armR: 'point_up',
          lookTarget: 'right',
        },
        initialCarryProp: 'none',
        actions: [],
      },
    ],
    shotProps: [
      {
        id: 'S18_doomstadt_banner',
        propId: 'doomstadt_banner',
        slot: 'wall_focus',
        posOverride: [1.15, 1.78, -0.85],
        scale: 1.05,
        initiallyVisible: false,
        rimGlow: true,
        rimColorHex: '#52FF9C',
        behaviors: [
          { type: 'appear', triggerAnchorId: 's18_doomstadt', offsetMs: 0, durationMs: 220 },
          { type: 'glint', triggerAnchorId: 's18_doomstadt', offsetMs: 220, durationMs: 360 },
        ],
      },
    ],
    vfx: [],
    overlay: {
      kind: 'diegetic_sign',
      style: 'brass_plaque',
      title: 'DOOMSTADT',
      subtitle: 'CAPITAL OF LATVERIA',
      position: 'top_right',
      triggerAnchorId: 's18_doomstadt',
      offsetMs: 0,
    },
    audio: {
      musicCue: { mood: 'M6', trackId: 'm6_doom_coronation', transition: 'crossfade', fadeMs: 280, gainDb: -18 },
      sfx: [{ id: 'stamp_thunk', triggerAnchorId: 's18_doomstadt', offsetMs: 0, gainDb: -11 }],
      zeroSfxVacuum: false,
    },
    worldStateAfter: ledger.snapshot('S18'),
    literalChecklist: {
      requiredEntities: ['doom_singed_scarred'],
      requiredProps: ['doomstadt_banner', 'diegetic_sign_doomstadt'],
      requiredAction: 'Victor points up to the raised Doomstadt banner as the DOOMSTADT plaque locks in.',
      forbiddenDetails: ['unscarred_doom'],
    },
  });

  // S19: Final CAM_PULL_FINALE Holding on Armored Doctor Doom!
  ledger.setTimeOfDay('night');
  ledger.setActiveSet('office_council');
  ledger.enterActorInSet('doom', 'office_council');
  ledger.addFlag('costume_change');
  shots.push({
    id: 'S19',
    archetype: 'T1',
    spokenClause: "and turned the world's most brilliant outcast into its most terrifying king.",
    sync: { startAnchorId: 's19_start', cutRule: 'CUT_STD', transitionIn: 'hard_cut' },
    stage: {
      setId: 'office_council',
      state: 'throne_chamber',
      cameraPreset: 'wide_council',
      cameraMotion: { type: 'pull_out', amount: 0.12, easing: 'easeOutQuad' },
    },
    actors: [
      {
        characterId: 'doom',
        variant: 'armored_doom',
        slot: 'actor_center',
        pos: [0.0, 0.08, -0.22],
        facing: 'front',
        initialPose: {
          eyes: 'angry_squint',
          brows: 'angry',
          mouth: 'frown',
          armL: 'rest',
          armR: 'raised',
          lookTarget: 'camera',
        },
        initialCarryProp: 'none',
        actions: [
          {
            triggerAnchorId: 's19_king',
            offsetMs: 0,
            patchPose: { armL: 'rest', armR: 'magic_palm', headTiltDeg: -2 },
          },
        ],
      },
    ],
    shotProps: [
      {
        id: 'S19_iron_throne',
        propId: 'iron_throne',
        slot: 'actor_center',
        posOverride: [0.0, 1.15, -0.78],
        scale: 1.08,
        initiallyVisible: true,
        rimGlow: true,
        rimColorHex: '#A6D8FF',
        behaviors: [],
      },
      {
        id: 'S19_kingdom_banner',
        propId: 'kingdom_crown_banner',
        slot: 'wall_focus',
        posOverride: [1.75, 1.85, -1.25],
        scale: 0.92,
        initiallyVisible: true,
        rimGlow: true,
        rimColorHex: '#FFE08A',
        behaviors: [],
      },
    ],
    vfx: [
      {
        id: 'S19_king_flare',
        preset: 'emerald_flare',
        triggerAnchorId: 's19_king',
        offsetMs: 0,
        durationMs: 1100,
        colorHex: '#38F288',
        pos: [0.55, 1.18, 0.25],
        scale: 1.15,
      },
    ],
    audio: {
      sfx: [],
      zeroSfxVacuum: true,
      zeroSfxTailSec: 1.5,
    },
    worldStateAfter: ledger.snapshot('S19'),
    literalChecklist: {
      requiredEntities: ['doom_armored_doom'],
      requiredProps: ['iron_throne', 'kingdom_crown_banner', 'emerald_flare'],
      requiredAction: 'Final CAM_PULL_FINALE holding on armored Doctor Doom commanding his throne chamber.',
      forbiddenDetails: ['unrelated_filler_props'],
    },
  });

  return EpisodeSpecSchema.parse({
    id: 'doom-lore-60s',
    title: 'The Lore of Dr. Doom Told in Under 12 Minutes',
    fps: DEFAULT_FPS,
    resolution: { width: 1920, height: 1080 },
    voice: {
      provider: 'elevenlabs',
      voiceId: 'env_default',
      modelId: 'eleven_multilingual_v2',
      speed: 1.04,
      stability: 0.58,
      style: 0.18,
    },
    props: {
      brass_headset: {
        assetPath: 'episodes/vertical-slice/assets/brass_headset.png',
        publicPath: 'assets/brass_headset.png',
        widthMeters: 0.84,
        heightMeters: 0.84,
        sourceMode: 'existing',
      },
    },
    cast: {
      doom: {
        id: 'doom',
        displayName: 'doctor doom',
        powerColorHex: '#38F288',
        variants: {
          armored_doom: {
            scale: 1.06,
            palette: {
              skin: '#EAB08A',
              hair: '#221A17',
              primary: '#236841',
              secondary: '#93A2B2',
              trousers: '#2D3844',
              shoes: '#1D242C',
              accent: '#E2B448',
            },
            outfitStyle: 'armored_cloak',
            hairStyle: 'hooded_cloak',
            steelMask: true,
            scarOverlay: 'severe',
            sootOverlay: false,
          },
          unmasked_scarred: {
            scale: 1.04,
            palette: {
              skin: '#EAB08A',
              hair: '#241B18',
              primary: '#236841',
              secondary: '#93A2B2',
              trousers: '#2D3844',
              shoes: '#1D242C',
              accent: '#E2B448',
            },
            outfitStyle: 'armored_cloak',
            hairStyle: 'victor_swept',
            steelMask: false,
            scarOverlay: 'severe',
            sootOverlay: false,
          },
          healed_fantasy: {
            scale: 1.04,
            palette: {
              skin: '#F2BE96',
              hair: '#281E1A',
              primary: '#236841',
              secondary: '#93A2B2',
              trousers: '#2D3844',
              shoes: '#1D242C',
              accent: '#E2B448',
            },
            outfitStyle: 'armored_cloak',
            hairStyle: 'victor_swept',
            steelMask: false,
            scarOverlay: 'none',
            sootOverlay: false,
          },
          boy_victor: {
            scale: 0.78,
            palette: {
              skin: '#F1BA92',
              hair: '#2D211B',
              primary: '#3B5240',
              secondary: '#6B7D8C',
              trousers: '#353C46',
              shoes: '#22262C',
            },
            outfitStyle: 'open_jacket',
            hairStyle: 'victor_swept',
            steelMask: false,
            scarOverlay: 'none',
            sootOverlay: false,
          },
          student: {
            scale: 1.0,
            palette: {
              skin: '#F1BA92',
              hair: '#2D211B',
              primary: '#4B6349',
              secondary: '#6D8594',
              trousers: '#37424F',
              shoes: '#242930',
            },
            outfitStyle: 'open_jacket',
            hairStyle: 'victor_swept',
            steelMask: false,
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
            steelMask: false,
            scarOverlay: 'severe',
            sootOverlay: true,
          },
        },
      },
      werner: {
        id: 'werner',
        displayName: 'werner',
        variants: {
          healer: {
            scale: 1.04,
            palette: {
              skin: '#EEBA95',
              hair: '#5A4636',
              primary: '#6E513A',
              secondary: '#DFD2BC',
              trousers: '#3D352E',
              shoes: '#26201B',
              accent: '#B88A44',
            },
            outfitStyle: 'open_jacket',
            hairStyle: 'reed_parted',
            steelMask: false,
            scarOverlay: 'none',
            sootOverlay: false,
          },
        },
      },
      cynthia: {
        id: 'cynthia',
        displayName: 'cynthia',
        variants: {
          mystic: {
            scale: 0.98,
            palette: {
              skin: '#F0BC98',
              hair: '#21191D',
              primary: '#5A223A',
              secondary: '#2D1A2B',
              trousers: '#241B29',
              shoes: '#1A131E',
              accent: '#D63838',
            },
            outfitStyle: 'open_jacket',
            hairStyle: 'long_wavy',
            steelMask: false,
            scarOverlay: 'none',
            sootOverlay: false,
          },
        },
      },
    },
    sets,
    worldStateLedger: ledger.getHistory(),
    chapters: [
      {
        id: 'ch1_doom_lore',
        title: 'The Lore of Dr. Doom',
        annotatedScript: annotatedBeats.join(' '),
        endHoldSec: 1.5,
        shots,
      },
    ],
  });
}
