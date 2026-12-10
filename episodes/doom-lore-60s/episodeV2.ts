import type { z } from 'zod';
import { DEFAULT_FPS, EpisodeSpecSchema, ShotSpecSchema, type EpisodeSpec } from '../../src/schema/episode';
import { buildAllRegisteredSets } from '../../src/remotion/sets/stageRegistry';
import { WorldStateLedger } from '../../src/director/worldStateLedger';

const SCENE_PUB = (name: string) => `episodes/doom-lore-60s/art/scenes/${name}.png`;

/**
 * Phase 2C Studio-Grade Style-Locked 2.5D EpisodeSpec:
 * "The Lore of Dr. Doom Told in Under 12 Minutes" (60s v2)
 *
 * - 18 Style-Locked Illustrated 2.5D scenes (<IllustratedScene25D />) + 2 crisp 2D Kinetic Documents (S14, S16)
 * - Clean S9a ("castle") vs S9b ("freezing tent") visual contrast split
 * - Byte-for-byte identical cleanText to `episodes/doom-lore-60s/script.txt` -> 100% cache hit on live ElevenLabs audio!
 */
export function buildDoomLore60sV2Episode(): EpisodeSpec {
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
    '[[a:s9a_start]] Victor von Doom was not born in a [[a:s9_castle]] castle.',
    '[[a:s9b_start]] He was born in a [[a:s9_tent]] freezing tent.',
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

  // S1: Grand celestial marble throne hall overlooking fractured cosmic planet
  ledger.setTimeOfDay('night');
  ledger.setActiveSet('office_council');
  ledger.registerActiveProp('iron_throne');
  shots.push({
    id: 'S1',
    archetype: 'T1',
    spokenClause: 'High above a fractured world sits an iron throne.',
    sync: { startAnchorId: 's1_start', cutRule: 'EXACT', transitionIn: 'hard_cut' },
    stage: { setId: 'office_council', state: 'throne_chamber', cameraPreset: 'wide_council' },
    illustratedScene: {
      imagePublicPath: SCENE_PUB('S1_throne_hall'),
      vfxPresets: ['cosmic_dust'],
      vignetteOpacity: 0.3,
      cameraMotion: { type: 'push_in', amount: 0.08, easing: 'easeOutQuad', microBreathing: true },
    },
    actors: [],
    shotProps: [],
    vfx: [],
    audio: {
      musicCue: { mood: 'M6', trackId: 'm6_iron_throne', transition: 'start', fadeMs: 180, gainDb: -18 },
      sfx: [{ id: 'metal_clink', triggerAnchorId: 's1_throne', offsetMs: 0, gainDb: -13 }],
      zeroSfxVacuum: false,
    },
    worldStateAfter: ledger.snapshot('S1'),
    literalChecklist: {
      requiredEntities: ['celestial_marble_throne_hall'],
      requiredProps: ['jagged_iron_throne', 'fractured_planet'],
      requiredAction: 'Establish grand celestial marble throne hall overlooking fractured cosmic planet.',
      forbiddenDetails: ['unrelated_filler_props'],
    },
  });

  // S2: Armored Doctor Doom enthroned + lowercase `doctor doom` callout
  ledger.ensureCharacter('doom', 'armored_doom', 'office_council');
  ledger.enterActorInSet('doom', 'office_council');
  shots.push({
    id: 'S2',
    archetype: 'T3',
    spokenClause: 'On it sits a man in a green cloak and a cold steel mask. His name is Doctor Doom.',
    sync: { startAnchorId: 's2_start', cutRule: 'CUT_STD', transitionIn: 'hard_cut' },
    stage: { setId: 'office_council', state: 'throne_chamber', cameraPreset: 'table_two_shot' },
    illustratedScene: {
      imagePublicPath: SCENE_PUB('S2_doom_enthroned'),
      vfxPresets: ['cosmic_dust'],
      vignetteOpacity: 0.28,
      cameraMotion: {
        type: 'push_in',
        initialScale: 1.38,
        originX: 50,
        originY: 63,
        amount: 0.08,
        easing: 'easeOutQuad',
        microBreathing: true,
      },
    },
    actors: [],
    shotProps: [],
    vfx: [],
    overlay: {
      kind: 'intro_callout',
      targetActorId: 'doom',
      text: 'doctor doom',
      side: 'left',
      theme: 'auto',
      anchorScreenPos: [870, 505],
      triggerAnchorId: 's2_doom',
      offsetMs: 0,
    },
    audio: {
      sfx: [{ id: 'ui_pop', triggerAnchorId: 's2_doom', offsetMs: 0, gainDb: -13 }],
      zeroSfxVacuum: false,
    },
    worldStateAfter: ledger.snapshot('S2'),
    literalChecklist: {
      requiredEntities: ['armored_doom'],
      requiredProps: ['iron_throne', 'callout_doctor_doom'],
      requiredAction: 'Reveal armored Doctor Doom on iron throne with doctor doom callout.',
      forbiddenDetails: ['black_callout_ink'],
    },
  });

  // S3: Armies of full-scale steel Doombots in formation
  shots.push({
    id: 'S3',
    archetype: 'T1',
    spokenClause: 'He commands armies of iron robots,',
    sync: { startAnchorId: 's3_start', cutRule: 'CUT_STD', transitionIn: 'hard_cut' },
    stage: { setId: 'office_council', state: 'throne_chamber', cameraPreset: 'wide_council' },
    illustratedScene: {
      imagePublicPath: SCENE_PUB('S3_robot_armies'),
      vfxPresets: ['dust_motes'],
      vignetteOpacity: 0.26,
      cameraMotion: { type: 'pan', amount: 0.04, panX: -48, panY: 0, easing: 'easeOutQuad', microBreathing: true },
    },
    actors: [],
    shotProps: [],
    vfx: [],
    audio: {
      sfx: [{ id: 'metal_clink', triggerAnchorId: 's3_robots', offsetMs: 0, gainDb: -11 }],
      zeroSfxVacuum: false,
    },
    worldStateAfter: ledger.snapshot('S3'),
    literalChecklist: {
      requiredEntities: ['armored_doom', 'robot_army'],
      requiredProps: ['citadel_courtyard'],
      requiredAction: 'Doctor Doom commands ranks of full-scale iron robots in citadel courtyard.',
      forbiddenDetails: ['unrelated_filler_props'],
    },
  });

  // S4: Vaulted stone hall — ancient emerald magic + animated emerald sparks
  shots.push({
    id: 'S4',
    archetype: 'T2',
    spokenClause: 'bends ancient magic,',
    sync: { startAnchorId: 's4_start', cutRule: 'CUT_STD', transitionIn: 'hard_cut' },
    stage: { setId: 'office_council', state: 'throne_chamber', cameraPreset: 'table_two_shot' },
    illustratedScene: {
      imagePublicPath: SCENE_PUB('S4_ancient_magic'),
      vfxPresets: ['emerald_sparks'],
      vignetteOpacity: 0.3,
      cameraMotion: {
        type: 'axial_punch',
        amount: 0.04,
        easing: 'easeOutQuad',
        punchTriggerAnchorId: 's4_magic',
        punchScale: 1.09,
        microBreathing: true,
      },
    },
    actors: [],
    shotProps: [],
    vfx: [],
    audio: {
      sfx: [{ id: 'emerald_blast', triggerAnchorId: 's4_magic', offsetMs: 0, gainDb: -14 }],
      zeroSfxVacuum: false,
    },
    worldStateAfter: ledger.snapshot('S4'),
    literalChecklist: {
      requiredEntities: ['armored_doom'],
      requiredProps: ['emerald_arcane_runes'],
      requiredAction: 'Doctor Doom weaves swirling emerald arcane magic in vaulted stone hall.',
      forbiddenDetails: ['unrelated_filler_props'],
    },
  });

  // S5: Elevated castle balcony overlooking vast medieval kingdom
  shots.push({
    id: 'S5',
    archetype: 'T1',
    spokenClause: 'and rules an entire kingdom without mercy.',
    sync: { startAnchorId: 's5_start', cutRule: 'CUT_STD', transitionIn: 'hard_cut' },
    stage: { setId: 'office_council', state: 'throne_chamber', cameraPreset: 'wide_council' },
    illustratedScene: {
      imagePublicPath: SCENE_PUB('S5_kingdom_balcony'),
      vfxPresets: ['snow'],
      vignetteOpacity: 0.24,
      cameraMotion: { type: 'push_in', amount: 0.06, panX: 22, panY: -10, easing: 'easeOutQuad', microBreathing: true },
    },
    actors: [],
    shotProps: [],
    vfx: [],
    audio: {
      sfx: [{ id: 'cloth_whoosh', triggerAnchorId: 's5_kingdom', offsetMs: 0, gainDb: -14 }],
      zeroSfxVacuum: false,
    },
    worldStateAfter: ledger.snapshot('S5'),
    literalChecklist: {
      requiredEntities: ['armored_doom'],
      requiredProps: ['medieval_kingdom_vista', 'emerald_banners'],
      requiredAction: 'Doctor Doom overlooks snow-dusted Eastern European kingdom from castle balcony.',
      forbiddenDetails: ['unrelated_filler_props'],
    },
  });

  // S6: Pastel lavender dream — Frame A (scarred snap) -> 1f white-gold halo flash on "snap" -> Frame B (scar erased!)
  ledger.setTimeOfDay('timeless');
  ledger.setActiveSet('mind_space');
  ledger.addFlag('healed');
  shots.push({
    id: 'S6',
    archetype: 'T5',
    spokenClause: 'With a single snap of his fingers, he could erase the hideous scar beneath that mask.',
    sync: { startAnchorId: 's6_start', cutRule: 'CUT_LEAD', transitionIn: 'dissolve_6f' },
    stage: { setId: 'mind_space', state: 'lavender_dream', cameraPreset: 'mcu_mind' },
    illustratedScene: {
      imagePublicPath: SCENE_PUB('S6_dream_snap_a'),
      imageBPublicPath: SCENE_PUB('S6_dream_snap_b'),
      swapAnchorId: 's6_snap',
      swapOffsetMs: 40,
      swapFlashHex: '#FFFDF0',
      swapFlashFrames: 1,
      swapShakeIntensity: 0,
      vfxPresets: ['dream_sparkles'],
      vignetteOpacity: 0.1,
      cameraMotion: { type: 'push_in', amount: 0.055, easing: 'easeInOutSine', microBreathing: true },
    },
    actors: [],
    shotProps: [],
    vfx: [],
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
      requiredEntities: ['unmasked_victor_healed'],
      requiredProps: ['lavender_dream_clouds'],
      requiredAction: 'Pastel dream snap with 1-frame white-gold halo flash erasing Victor’s facial scar.',
      forbiddenDetails: ['unrelated_filler_props'],
    },
  });

  // S7: 0f MUSIC HARD-DROP RUG-PULL — stark shadowed steel mask close-up
  ledger.setTimeOfDay('night');
  ledger.setActiveSet('office_council');
  ledger.addFlag('costume_change');
  shots.push({
    id: 'S7',
    archetype: 'T2',
    spokenClause: "But he won't.",
    sync: { startAnchorId: 's7_start', cutRule: 'EXACT', transitionIn: 'hard_cut' },
    stage: { setId: 'office_council', state: 'throne_chamber', cameraPreset: 'desk_focus' },
    illustratedScene: {
      imagePublicPath: SCENE_PUB('S7_mask_rugpull'),
      vfxPresets: [],
      vignetteOpacity: 0.42,
      cameraMotion: { type: 'static', amount: 0, easing: 'linear', microBreathing: false },
    },
    actors: [],
    shotProps: [],
    vfx: [],
    audio: {
      musicCue: { mood: 'SILENCE', trackId: 'silence_hard_drop', transition: 'hard_drop', fadeMs: 15, gainDb: -60 },
      sfx: [],
      zeroSfxVacuum: true,
    },
    worldStateAfter: ledger.snapshot('S7'),
    literalChecklist: {
      requiredEntities: ['armored_doom_mask'],
      requiredProps: ['cold_steel_mask'],
      requiredAction: 'Brutal dead-still cut to cold steel mask with 0f music hard-drop silence.',
      forbiddenDetails: ['unrelated_filler_props'],
    },
  });

  // S8: Lush snowy Carpathian mountain camp + animated snow + LATVERIA diegetic title
  ledger.setTimeOfDay('night');
  ledger.setActiveSet('outdoor_terrain');
  ledger.addFlag('flashback');
  shots.push({
    id: 'S8',
    archetype: 'T1',
    spokenClause: 'To understand why, you have to go back to a snowy mountain camp in Latveria.',
    sync: { startAnchorId: 's8_start', cutRule: 'CUT_PRELAP', transitionIn: 'hard_cut' },
    stage: { setId: 'outdoor_terrain', state: 'snow_mountain', cameraPreset: 'wide_ridge' },
    illustratedScene: {
      imagePublicPath: SCENE_PUB('S8_latveria_camp'),
      vfxPresets: ['snow', 'fire_flicker'],
      vignetteOpacity: 0.25,
      cameraMotion: { type: 'dolly', amount: 0.05, panX: -36, panY: 0, easing: 'linear', microBreathing: true },
    },
    actors: [],
    shotProps: [],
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
      requiredEntities: ['latveria_winter_camp'],
      requiredProps: ['painted_wagons', 'campfire', 'diegetic_sign_latveria', 'snow'],
      requiredAction: 'Establish snowy Latverian Carpathian camp with animated snow and LATVERIA title.',
      forbiddenDetails: ['unrelated_filler_props'],
    },
  });

  // S9a: Looming dark gothic stone fortress on snowy mountain peak ("not born in a castle")
  shots.push({
    id: 'S9a',
    archetype: 'T1',
    spokenClause: 'Victor von Doom was not born in a castle.',
    sync: { startAnchorId: 's9a_start', cutRule: 'CUT_STD', transitionIn: 'hard_cut' },
    stage: { setId: 'outdoor_terrain', state: 'snow_mountain', cameraPreset: 'wide_ridge' },
    illustratedScene: {
      imagePublicPath: SCENE_PUB('S9a_gothic_castle'),
      vfxPresets: ['snow'],
      vignetteOpacity: 0.3,
      cameraMotion: { type: 'push_in', amount: 0.06, panY: -16, easing: 'easeOutQuad', microBreathing: true },
    },
    actors: [],
    shotProps: [],
    vfx: [],
    audio: {
      sfx: [{ id: 'metal_clink', triggerAnchorId: 's9_castle', offsetMs: 0, gainDb: -16 }],
      zeroSfxVacuum: false,
    },
    worldStateAfter: ledger.snapshot('S9a'),
    literalChecklist: {
      requiredEntities: ['gothic_mountain_castle'],
      requiredProps: ['snowy_peak'],
      requiredAction: 'Looming gothic fortress castle perched high on a snowy mountain peak.',
      forbiddenDetails: ['unrelated_filler_props'],
    },
  });

  // S9b: Instant parallel contrast cut — humble snow-covered freezing tent + young Victor + `victor` callout
  ledger.ensureCharacter('doom', 'boy_victor', 'outdoor_terrain');
  ledger.enterActorInSet('doom', 'outdoor_terrain');
  shots.push({
    id: 'S9b',
    archetype: 'T3',
    spokenClause: 'He was born in a freezing tent.',
    sync: { startAnchorId: 's9b_start', cutRule: 'CUT_STD', transitionIn: 'hard_cut' },
    stage: { setId: 'outdoor_terrain', state: 'snow_mountain', cameraPreset: 'wide_ridge' },
    illustratedScene: {
      imagePublicPath: SCENE_PUB('S9b_freezing_tent'),
      vfxPresets: ['snow', 'fire_flicker'],
      vignetteOpacity: 0.28,
      cameraMotion: { type: 'push_in', amount: 0.05, easing: 'easeOutQuad', microBreathing: true },
    },
    actors: [],
    shotProps: [],
    vfx: [],
    overlay: {
      kind: 'intro_callout',
      targetActorId: 'doom',
      text: 'victor',
      side: 'left',
      theme: 'auto',
      anchorScreenPos: [1175, 620],
      triggerAnchorId: 's9b_start',
      offsetMs: 60,
    },
    audio: {
      sfx: [{ id: 'cloth_whoosh', triggerAnchorId: 's9_tent', offsetMs: 0, gainDb: -15 }],
      zeroSfxVacuum: false,
    },
    worldStateAfter: ledger.snapshot('S9b'),
    literalChecklist: {
      requiredEntities: ['victor_child'],
      requiredProps: ['freezing_tent', 'callout_victor'],
      requiredAction: 'Parallel contrast cut to young Victor bundled beside a humble snow-covered tent.',
      forbiddenDetails: ['black_callout_ink'],
    },
  });

  // S10: Warm firelit Romani camp — Werner carrying open wooden medicine box beside young Victor + `werner` callout
  ledger.ensureCharacter('werner', 'healer', 'outdoor_terrain');
  ledger.enterActorInSet('werner', 'outdoor_terrain');
  shots.push({
    id: 'S10',
    archetype: 'T3',
    spokenClause: 'His father, Werner, was a gentle healer who carried nothing but a wooden medicine box.',
    sync: { startAnchorId: 's10_start', cutRule: 'CUT_STD', transitionIn: 'hard_cut' },
    stage: { setId: 'outdoor_terrain', state: 'snow_mountain', cameraPreset: 'ridge_two_shot' },
    illustratedScene: {
      imagePublicPath: SCENE_PUB('S10_werner_healer'),
      vfxPresets: ['snow', 'fire_flicker', 'embers'],
      vignetteOpacity: 0.24,
      cameraMotion: { type: 'pan', amount: 0.04, panX: 28, panY: 0, easing: 'easeInOutSine', microBreathing: true },
    },
    actors: [],
    shotProps: [],
    vfx: [],
    overlay: {
      kind: 'intro_callout',
      targetActorId: 'werner',
      text: 'werner',
      side: 'left',
      theme: 'auto',
      anchorScreenPos: [775, 585],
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
      requiredEntities: ['werner', 'victor_child'],
      requiredProps: ['wooden_medicine_box', 'callout_werner'],
      requiredAction: 'Gentle bearded Werner holds open wooden apothecary medicine box beside young Victor.',
      forbiddenDetails: ['black_callout_ink'],
    },
  });

  // S11: Dark snowy pine clearing — fierce Cynthia facing towering horned crimson demon + `cynthia` callout
  ledger.exitActorFromSet('werner', 'outdoor_terrain');
  ledger.ensureCharacter('cynthia', 'mystic', 'outdoor_terrain');
  ledger.enterActorInSet('cynthia', 'outdoor_terrain');
  shots.push({
    id: 'S11',
    archetype: 'T3',
    spokenClause: 'His mother, Cynthia, was not gentle—she struck a dark bargain with a demon,',
    sync: { startAnchorId: 's11_start', cutRule: 'CUT_STD', transitionIn: 'hard_cut' },
    stage: { setId: 'outdoor_terrain', state: 'snow_mountain', cameraPreset: 'ridge_two_shot' },
    illustratedScene: {
      imagePublicPath: SCENE_PUB('S11_cynthia_demon'),
      vfxPresets: ['embers', 'fire_flicker', 'snow'],
      vignetteOpacity: 0.34,
      cameraMotion: { type: 'push_in', amount: 0.06, easing: 'easeOutQuad', microBreathing: true },
    },
    actors: [],
    shotProps: [],
    vfx: [],
    overlay: {
      kind: 'intro_callout',
      targetActorId: 'cynthia',
      text: 'cynthia',
      side: 'left',
      theme: 'auto',
      anchorScreenPos: [825, 600],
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
      requiredEntities: ['cynthia', 'crimson_demon'],
      requiredProps: ['crimson_runes', 'callout_cynthia'],
      requiredAction: 'Fierce Cynthia faces a towering horned crimson demon rising from hellfire.',
      forbiddenDetails: ['black_callout_ink'],
    },
  });

  // S12: Frame A -> Frame B roaring hellfire vortex engulfing Cynthia as young Victor lunges forward
  shots.push({
    id: 'S12',
    archetype: 'T6',
    spokenClause: 'and hellfire took her soul before Victor could stop it.',
    sync: { startAnchorId: 's12_start', cutRule: 'CUT_STD', transitionIn: 'hard_cut' },
    stage: { setId: 'outdoor_terrain', state: 'snow_mountain', cameraPreset: 'wide_ridge' },
    illustratedScene: {
      imagePublicPath: SCENE_PUB('S12_hellfire_a'),
      imageBPublicPath: SCENE_PUB('S12_hellfire_b'),
      swapAnchorId: 's12_hellfire',
      swapOffsetMs: 40,
      swapFlashHex: '#FFB068',
      swapFlashFrames: 1,
      swapShakeIntensity: 24,
      swapShakeDurationMs: 560,
      vfxPresets: ['embers', 'fire_flicker'],
      vignetteOpacity: 0.36,
      cameraMotion: { type: 'push_in', amount: 0.06, easing: 'easeOutQuad', microBreathing: true },
    },
    actors: [],
    shotProps: [],
    vfx: [],
    audio: {
      sfx: [{ id: 'emerald_blast', triggerAnchorId: 's12_hellfire', offsetMs: 0, gainDb: -10 }],
      zeroSfxVacuum: false,
    },
    worldStateAfter: ledger.snapshot('S12'),
    literalChecklist: {
      requiredEntities: ['cynthia', 'victor_child'],
      requiredProps: ['hellfire_vortex'],
      requiredAction: 'Roaring hellfire vortex engulfs Cynthia while young Victor lunges forward.',
      forbiddenDetails: ['unrelated_filler_props'],
    },
  });

  // S13: Cluttered 1950s American university dorm-lab — college Victor sketching impossible machine
  ledger.setTimeOfDay('day');
  ledger.setActiveSet('university_dorm_lab');
  ledger.setPresentActors(['doom'], 'university_dorm_lab');
  ledger.addFlag('time_skip');
  shots.push({
    id: 'S13',
    archetype: 'T1',
    spokenClause: 'Years later in an American university lab, Victor sketched an impossible machine to bring her back.',
    sync: { startAnchorId: 's13_start', cutRule: 'CUT_PRELAP', transitionIn: 'hard_cut' },
    stage: { setId: 'university_dorm_lab', state: 'study_day', cameraPreset: 'mcu_victor_desk' },
    illustratedScene: {
      imagePublicPath: SCENE_PUB('S13_university_lab'),
      vfxPresets: ['god_rays', 'dust_motes'],
      vignetteOpacity: 0.2,
      cameraMotion: { type: 'push_in', amount: 0.065, panX: 18, panY: 0, easing: 'easeOutQuad', microBreathing: true },
    },
    actors: [],
    shotProps: [],
    vfx: [],
    audio: {
      musicCue: { mood: 'M3', trackId: 'm3_university_lab', transition: 'crossfade', fadeMs: 300, gainDb: -19 },
      sfx: [{ id: 'pen_scratch', triggerAnchorId: 's13_machine', offsetMs: 0, gainDb: -12 }],
      zeroSfxVacuum: false,
    },
    worldStateAfter: ledger.snapshot('S13'),
    literalChecklist: {
      requiredEntities: ['victor_student'],
      requiredProps: ['university_lab', 'copper_coil_machine'],
      requiredAction: 'College-aged Victor intensely sketches portal blueprints in cluttered 1950s university lab.',
      forbiddenDetails: ['scar_overlay'],
    },
  });

  // S14: Keep existing crisp 2D <KineticDocument template="parchment" /> with SVG red-pen circles + 1.18x punch-in
  shots.push({
    id: 'S14',
    archetype: 'T4',
    spokenClause: 'One miscalculation on his blueprint',
    sync: { startAnchorId: 's14_start', cutRule: 'CUT_LEAD', transitionIn: 'hard_cut' },
    stage: { setId: 'doc_2d_stage', state: 'parchment_light', cameraPreset: 'flat_doc' },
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
        punchInScale: 1.18,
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

  // S15: Frame A (overloading emerald lab) -> 1f whiteout flash + damped shake -> Frame B (shattered smoking lab + fresh facial scar!)
  ledger.setTimeOfDay('night');
  ledger.setActiveSet('university_dorm_lab');
  ledger.applyCharacterInjury('doom', 'singed_scarred', 'lab_explosion_face_scar');
  shots.push({
    id: 'S15',
    archetype: 'T6',
    spokenClause: 'blew the lab apart, scarred his face,',
    sync: { startAnchorId: 's15_start', cutRule: 'EXACT', transitionIn: 'hard_cut' },
    stage: { setId: 'university_dorm_lab', state: 'surge_night', cameraPreset: 'two_shot_warn' },
    illustratedScene: {
      imagePublicPath: SCENE_PUB('S15_lab_blast_a'),
      imageBPublicPath: SCENE_PUB('S15_lab_blast_b'),
      swapAnchorId: 's15_blew',
      swapOffsetMs: 120,
      swapFlashHex: '#FFFFFF',
      swapFlashFrames: 1,
      swapShakeIntensity: 28,
      swapShakeDurationMs: 560,
      vfxPresets: ['emerald_sparks'],
      vignetteOpacity: 0.34,
      cameraMotion: { type: 'push_in', amount: 0.05, easing: 'easeOutQuad', microBreathing: true },
    },
    actors: [],
    shotProps: [],
    vfx: [],
    audio: {
      musicCue: { mood: 'M4', trackId: 'm4_lab_catastrophe', transition: 'crossfade', fadeMs: 200, gainDb: -18 },
      sfx: [{ id: 'emerald_blast', triggerAnchorId: 's15_blew', offsetMs: 0, gainDb: -8 }],
      zeroSfxVacuum: false,
    },
    worldStateAfter: ledger.snapshot('S15'),
    literalChecklist: {
      requiredEntities: ['victor_scarred'],
      requiredProps: ['shattered_lab'],
      requiredAction: 'Overloading copper-coil machine detonates into shattered smoking lab and scars Victor.',
      forbiddenDetails: ['unrelated_filler_props'],
    },
  });

  // S16: Keep existing crisp 2D <KineticDocument template="diploma" /> (with +10% widened crimson EXPELLED box!)
  shots.push({
    id: 'S16',
    archetype: 'T4',
    spokenClause: 'and got him stamped expelled.',
    sync: { startAnchorId: 's16_start', cutRule: 'CUT_LEAD', transitionIn: 'hard_cut' },
    stage: { setId: 'doc_2d_stage', state: 'diploma_light', cameraPreset: 'flat_doc' },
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

  // S17: Moody dusk mountain road — cloaked scarred Victor marching home toward dark fortress
  ledger.setTimeOfDay('dusk');
  ledger.setActiveSet('street_exterior');
  ledger.enterActorInSet('doom', 'street_exterior');
  shots.push({
    id: 'S17',
    archetype: 'T1',
    spokenClause: 'So he marched home,',
    sync: { startAnchorId: 's17_start', cutRule: 'CUT_PRELAP', transitionIn: 'hard_cut' },
    stage: { setId: 'street_exterior', state: 'dusk_amber', cameraPreset: 'wide_street' },
    illustratedScene: {
      imagePublicPath: SCENE_PUB('S17_march_home'),
      vfxPresets: ['snow'],
      vignetteOpacity: 0.26,
      cameraMotion: { type: 'dolly', amount: 0.05, panX: -44, panY: 0, easing: 'linear', microBreathing: true },
    },
    actors: [],
    shotProps: [],
    vfx: [],
    audio: {
      sfx: [{ id: 'cloth_whoosh', triggerAnchorId: 's17_marched', offsetMs: 0, gainDb: -15 }],
      zeroSfxVacuum: false,
    },
    worldStateAfter: ledger.snapshot('S17'),
    literalChecklist: {
      requiredEntities: ['victor_scarred_cloaked'],
      requiredProps: ['snowy_mountain_road', 'distant_fortress'],
      requiredAction: 'Cloaked scarred Victor strides resolutely home along snow-lined mountain road.',
      forbiddenDetails: ['unscarred_doom'],
    },
  });

  // S18: Grand dusk capital plaza — armored Doom + code-native DOOMSTADT diegetic banner/sign
  ledger.setTimeOfDay('night');
  ledger.addFlag('costume_change');
  shots.push({
    id: 'S18',
    archetype: 'T1',
    spokenClause: 'conquered his own country, renamed the capital Doomstadt,',
    sync: { startAnchorId: 's18_start', cutRule: 'CUT_STD', transitionIn: 'hard_cut' },
    stage: { setId: 'street_exterior', state: 'midnight_rain', cameraPreset: 'two_shot_street' },
    illustratedScene: {
      imagePublicPath: SCENE_PUB('S18_doomstadt_plaza'),
      vfxPresets: ['snow', 'dust_motes'],
      vignetteOpacity: 0.28,
      cameraMotion: { type: 'push_in', amount: 0.06, easing: 'easeOutQuad', microBreathing: true },
    },
    actors: [],
    shotProps: [],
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
      requiredEntities: ['armored_doom'],
      requiredProps: ['doomstadt_plaza', 'diegetic_sign_doomstadt'],
      requiredAction: 'Armored Doom stands victorious in conquered capital plaza with DOOMSTADT plaque.',
      forbiddenDetails: ['unrelated_filler_props'],
    },
  });

  // S19: Monumental return to celestial marble throne hall — CAM_PULL_FINALE (1.10 -> 1.00) + motes
  ledger.setTimeOfDay('night');
  ledger.setActiveSet('office_council');
  ledger.enterActorInSet('doom', 'office_council');
  shots.push({
    id: 'S19',
    archetype: 'T1',
    spokenClause: "and turned the world's most brilliant outcast into its most terrifying king.",
    sync: { startAnchorId: 's19_start', cutRule: 'CUT_STD', transitionIn: 'hard_cut' },
    stage: { setId: 'office_council', state: 'throne_chamber', cameraPreset: 'wide_council' },
    illustratedScene: {
      imagePublicPath: SCENE_PUB('S19_throne_finale'),
      vfxPresets: ['cosmic_dust', 'emerald_sparks'],
      vignetteOpacity: 0.3,
      cameraMotion: { type: 'pull_out', amount: 0.1, easing: 'easeOutQuad', microBreathing: true },
    },
    actors: [],
    shotProps: [],
    vfx: [],
    audio: {
      sfx: [],
      zeroSfxVacuum: true,
      zeroSfxTailSec: 1.5,
    },
    worldStateAfter: ledger.snapshot('S19'),
    literalChecklist: {
      requiredEntities: ['armored_doom'],
      requiredProps: ['iron_throne', 'emerald_braziers'],
      requiredAction: 'Monumental CAM_PULL_FINALE holding on armored Doctor Doom enthroned in majesty.',
      forbiddenDetails: ['unrelated_filler_props'],
    },
  });

  return EpisodeSpecSchema.parse({
    id: 'doom-lore-60s',
    title: 'The Lore of Dr. Doom Told in Under 12 Minutes (Phase 2C Illustrated 2.5D)',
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
    props: {},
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
        id: 'ch1_doom_lore_v2',
        title: 'The Lore of Dr. Doom (Phase 2C)',
        annotatedScript: annotatedBeats.join(' '),
        endHoldSec: 1.5,
        shots,
      },
    ],
  });
}
