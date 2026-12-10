import type { SpatialSlotName, StageSetSpec, StageSlotSpec, Vec3 } from '../../schema/episode';

export interface RegisteredStageDefinition {
  spec: StageSetSpec;
  description: string;
  tags: string[];
  slots: Record<SpatialSlotName, StageSlotSpec>;
  baseProps: string[];
  groupProps: Record<string, string[]>;
}

const DEFAULT_HAND_SLOT: StageSlotSpec = {
  pos: [0.36, 1.05, 0.14],
  defaultScale: 0.56,
  mountType: 'actor_hand_R',
};

export const STAGE_REGISTRY: Record<string, RegisteredStageDefinition> = {
  university_dorm_lab: {
    description: 'Empire State University dorm lab with oak floors, corkboard, banker lamp, dorm window, chalkboard wall, doorway, and mahogany workbench.',
    tags: ['dorm', 'university', 'lab', 'classroom', 'chalkboard', 'workbench', 'academic'],
    baseProps: ['dorm_doorway', 'crimson_rug', 'oak_floor'],
    groupProps: {
      corkboard_and_lamp: ['banker_lamp', 'corkboard_blueprints', 'credenza'],
      dorm_window: ['dorm_window', 'campus_view'],
      workbench_and_machine: [
        'brass_headset',
        'mahogany_workbench',
        'knife_switch_console',
        'copper_coils',
        'tesla_tower',
      ],
      chalkboard_wall: ['chalkboard_equations', 'chalkboard'],
    },
    slots: {
      actor_left: { pos: [-0.85, 0, -0.15], defaultScale: 1, defaultFacing: 'right', mountType: 'world' },
      actor_center: { pos: [0.0, 0, -0.25], defaultScale: 1, defaultFacing: 'front', mountType: 'world' },
      actor_right: { pos: [0.68, 0, -0.25], defaultScale: 1, defaultFacing: 'left', mountType: 'world' },
      doorway: { pos: [-3.15, 0, -1.2], defaultScale: 1, defaultFacing: 'front', mountType: 'world' },
      desk_surface: { pos: [1.6, 1.38, -1.07], defaultScale: 0.84, mountType: 'world' },
      floor_front: { pos: [0.0, 0.42, 0.65], defaultScale: 0.72, mountType: 'world' },
      wall_focus: { pos: [-0.55, 2.15, -2.25], defaultScale: 1.0, mountType: 'world' },
      hand_prop_R: { ...DEFAULT_HAND_SLOT },
      window_vista: { pos: [0.35, 2.35, -2.35], defaultScale: 1.0, mountType: 'world' },
    },
    spec: {
      id: 'university_dorm_lab',
      kind: 'procedural_r3f',
      baseProps: ['dorm_doorway', 'crimson_rug', 'oak_floor'],
      groupProps: {
        corkboard_and_lamp: ['banker_lamp', 'corkboard_blueprints', 'credenza'],
        dorm_window: ['dorm_window', 'campus_view'],
        workbench_and_machine: ['brass_headset', 'mahogany_workbench', 'knife_switch_console', 'copper_coils'],
        chalkboard_wall: ['chalkboard_equations', 'chalkboard'],
      },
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
          framesSlots: ['actor_left', 'actor_center', 'actor_right', 'doorway', 'desk_surface', 'floor_front', 'window_vista', 'hand_prop_R'],
        },
        mcu_victor_desk: {
          pos: [0.42, 1.56, 3.65],
          lookAt: [0.68, 1.38, -0.65],
          fov: 34,
          framesSlots: ['actor_right', 'desk_surface', 'hand_prop_R'],
        },
        chalkboard_medium: {
          pos: [-0.45, 1.52, 4.55],
          lookAt: [-0.45, 1.35, -0.45],
          fov: 35,
          framesSlots: ['actor_left', 'actor_center', 'wall_focus', 'hand_prop_R'],
        },
        two_shot_warn: {
          pos: [-0.1, 1.56, 4.7],
          lookAt: [0.15, 1.32, -0.4],
          fov: 35,
          framesSlots: ['actor_left', 'actor_center', 'actor_right', 'desk_surface', 'hand_prop_R'],
        },
        doorway_finale: {
          pos: [-3.15, 1.55, 3.65],
          lookAt: [-3.15, 1.36, -1.2],
          fov: 36,
          framesSlots: ['doorway', 'hand_prop_R'],
        },
      },
    },
  },

  street_exterior: {
    description: 'Cobblestone city street exterior with brick townhouses, iron streetlamp, storefront archway, newsstand crate, and rain/fog/daylight atmosphere.',
    tags: ['street', 'alley', 'city', 'cobblestone', 'sidewalk', 'streetlamp', 'archway', 'town', 'road', 'midnight'],
    baseProps: ['cobblestones', 'streetlamp', 'storefront_archway', 'brick_facade', 'street_sidewalk'],
    groupProps: {
      street_lamp: ['streetlamp', 'lamp_cone'],
      newsstand_crate: ['street_crate', 'newspaper_rack'],
      archway_door: ['storefront_archway', 'street_doorway'],
      skyline_facade: ['brick_facade', 'lit_windows'],
    },
    slots: {
      actor_left: { pos: [-1.45, 0, 0.2], defaultScale: 1, defaultFacing: 'right', mountType: 'world' },
      actor_center: { pos: [0.0, 0, 0.15], defaultScale: 1, defaultFacing: 'front', mountType: 'world' },
      actor_right: { pos: [1.45, 0, 0.2], defaultScale: 1, defaultFacing: 'left', mountType: 'world' },
      doorway: { pos: [-2.75, 0, -1.25], defaultScale: 1, defaultFacing: 'right', mountType: 'world' },
      desk_surface: { pos: [1.85, 1.15, -0.6], defaultScale: 0.72, mountType: 'world' },
      floor_front: { pos: [0.2, 0.42, 0.85], defaultScale: 0.68, mountType: 'world' },
      wall_focus: { pos: [0.0, 2.05, -2.32], defaultScale: 1.0, mountType: 'world' },
      hand_prop_R: { ...DEFAULT_HAND_SLOT },
      window_vista: { pos: [2.25, 2.05, -2.28], defaultScale: 1.0, mountType: 'world' },
    },
    spec: {
      id: 'street_exterior',
      kind: 'procedural_r3f',
      baseProps: ['cobblestones', 'streetlamp', 'storefront_archway', 'brick_facade', 'street_sidewalk'],
      groupProps: {
        street_lamp: ['streetlamp', 'lamp_cone'],
        newsstand_crate: ['street_crate', 'newspaper_rack'],
        archway_door: ['storefront_archway', 'street_doorway'],
        skyline_facade: ['brick_facade', 'lit_windows'],
      },
      states: {
        day_clear: {
          backdropLuminance: 'light',
          skyHex: ['#A6CBE8', '#D9E8F5'],
          wallTintHex: '#B67B62',
          ambientIntensity: 1.35,
          keyLightHex: '#FFF5DD',
          keyLightIntensity: 1.85,
          keyLightPos: [4.0, 7.2, 5.2],
          lampIntensity: 0.15,
          emeraldCoilIntensity: 0,
          godRayOpacity: 0.16,
          visibleGroups: ['street_lamp', 'newsstand_crate', 'archway_door', 'skyline_facade'],
          hiddenGroups: [],
          weather: 'dust_motes',
          ambienceMood: 'street_wind',
        },
        dusk_amber: {
          backdropLuminance: 'dark',
          skyHex: ['#3A3252', '#C26C52'],
          wallTintHex: '#7E5449',
          ambientIntensity: 0.9,
          keyLightHex: '#FFBA86',
          keyLightIntensity: 1.35,
          keyLightPos: [-4.5, 4.8, 4.4],
          lampIntensity: 1.6,
          emeraldCoilIntensity: 0,
          godRayOpacity: 0.1,
          visibleGroups: ['street_lamp', 'newsstand_crate', 'archway_door', 'skyline_facade'],
          hiddenGroups: [],
          weather: 'dust_motes',
          ambienceMood: 'street_wind',
        },
        midnight_rain: {
          backdropLuminance: 'dark',
          skyHex: ['#141D2E', '#0C1220'],
          wallTintHex: '#4C5566',
          ambientIntensity: 0.68,
          keyLightHex: '#9EC0E6',
          keyLightIntensity: 0.95,
          keyLightPos: [-3.0, 6.2, 4.5],
          lampIntensity: 2.25,
          emeraldCoilIntensity: 0,
          godRayOpacity: 0.14,
          visibleGroups: ['street_lamp', 'newsstand_crate', 'archway_door', 'skyline_facade'],
          hiddenGroups: [],
          weather: 'rain',
          ambienceMood: 'street_wind',
        },
      },
      cameras: {
        wide_street: {
          pos: [0.0, 1.92, 6.85],
          lookAt: [0.0, 1.28, -0.5],
          fov: 38,
          framesSlots: ['actor_left', 'actor_center', 'actor_right', 'doorway', 'desk_surface', 'floor_front', 'wall_focus', 'window_vista', 'hand_prop_R'],
        },
        mcu_center: {
          pos: [0.05, 1.48, 4.75],
          lookAt: [0.05, 1.16, 0.1],
          fov: 37,
          framesSlots: ['actor_center', 'floor_front', 'wall_focus', 'hand_prop_R'],
        },
        two_shot_street: {
          pos: [0.0, 1.62, 5.55],
          lookAt: [0.0, 1.24, 0.0],
          fov: 37,
          framesSlots: ['actor_left', 'actor_center', 'actor_right', 'floor_front', 'wall_focus', 'hand_prop_R'],
        },
        doorway_angle: {
          pos: [-1.45, 1.62, 5.35],
          lookAt: [-1.65, 1.22, -0.65],
          fov: 38,
          framesSlots: ['doorway', 'actor_left', 'actor_center', 'floor_front', 'hand_prop_R'],
        },
      },
    },
  },

  office_council: {
    description: 'Wood-paneled Harbor Council Chamber / executive office with polished oak conference table, brass lamp, framed harbor wall map, arched window, and double doors.',
    tags: ['office', 'council', 'chamber', 'headquarters', 'table', 'desk', 'map', 'boardroom', 'ministry', 'hall'],
    baseProps: ['oak_table', 'council_doorway', 'wood_paneling', 'brass_sconces'],
    groupProps: {
      council_table: ['oak_table', 'desk_lamp'],
      wall_map: ['harbor_wall_map', 'wall_map', 'framed_crest'],
      council_window: ['arched_window', 'harbor_skyline'],
      council_door: ['council_doorway', 'archway'],
    },
    slots: {
      actor_left: { pos: [-1.25, 0, -0.25], defaultScale: 1, defaultFacing: 'right', mountType: 'world' },
      actor_center: { pos: [0.0, 0, -0.35], defaultScale: 1, defaultFacing: 'front', mountType: 'world' },
      actor_right: { pos: [1.25, 0, -0.25], defaultScale: 1, defaultFacing: 'left', mountType: 'world' },
      doorway: { pos: [-2.85, 0, -1.45], defaultScale: 1, defaultFacing: 'right', mountType: 'world' },
      desk_surface: { pos: [0.05, 1.24, 0.42], defaultScale: 0.72, mountType: 'world' },
      floor_front: { pos: [-0.85, 0.4, 0.92], defaultScale: 0.65, mountType: 'world' },
      wall_focus: { pos: [0.05, 2.25, -2.3], defaultScale: 1.0, mountType: 'world' },
      hand_prop_R: { ...DEFAULT_HAND_SLOT },
      window_vista: { pos: [2.75, 2.2, -2.3], defaultScale: 1.0, mountType: 'world' },
    },
    spec: {
      id: 'office_council',
      kind: 'procedural_r3f',
      baseProps: ['oak_table', 'council_doorway', 'wood_paneling', 'brass_sconces'],
      groupProps: {
        council_table: ['oak_table', 'desk_lamp'],
        wall_map: ['harbor_wall_map', 'wall_map', 'framed_crest'],
        council_window: ['arched_window', 'harbor_skyline'],
        council_door: ['council_doorway', 'archway'],
      },
      states: {
        council_day: {
          backdropLuminance: 'light',
          skyHex: ['#D5CEBF', '#BCB4A4'],
          wallTintHex: '#C7BDA9',
          ambientIntensity: 1.22,
          keyLightHex: '#FFF2DA',
          keyLightIntensity: 1.65,
          keyLightPos: [3.2, 6.0, 4.6],
          lampIntensity: 1.15,
          emeraldCoilIntensity: 0,
          godRayOpacity: 0.16,
          visibleGroups: ['council_table', 'wall_map', 'council_window', 'council_door'],
          hiddenGroups: [],
          weather: 'dust_motes',
          ambienceMood: 'office_hum',
        },
        council_night: {
          backdropLuminance: 'dark',
          skyHex: ['#1A2332', '#101622'],
          wallTintHex: '#4E5758',
          ambientIntensity: 0.76,
          keyLightHex: '#C7DDF5',
          keyLightIntensity: 1.05,
          keyLightPos: [2.6, 5.4, 4.4],
          lampIntensity: 2.1,
          emeraldCoilIntensity: 0,
          godRayOpacity: 0.04,
          visibleGroups: ['council_table', 'wall_map', 'council_window', 'council_door'],
          hiddenGroups: [],
          weather: 'dust_motes',
          ambienceMood: 'office_hum',
        },
        aftermath_smoke: {
          backdropLuminance: 'dark',
          skyHex: ['#232730', '#161920'],
          wallTintHex: '#595A5D',
          ambientIntensity: 0.72,
          keyLightHex: '#FFE0B5',
          keyLightIntensity: 1.05,
          keyLightPos: [-2.4, 5.2, 4.2],
          lampIntensity: 1.75,
          emeraldCoilIntensity: 0,
          godRayOpacity: 0.05,
          visibleGroups: ['council_table', 'wall_map', 'council_window', 'council_door'],
          hiddenGroups: [],
          weather: 'ash',
          ambienceMood: 'office_hum',
        },
        throne_chamber: {
          backdropLuminance: 'dark',
          skyHex: ['#141922', '#0B0F16'],
          wallTintHex: '#2F3842',
          ambientIntensity: 0.78,
          keyLightHex: '#B6D4E8',
          keyLightIntensity: 1.18,
          keyLightPos: [2.4, 5.8, 4.6],
          lampIntensity: 1.2,
          emeraldCoilIntensity: 0,
          godRayOpacity: 0.08,
          visibleGroups: ['council_window', 'council_door'],
          hiddenGroups: ['council_table', 'wall_map'],
          weather: 'ash',
          ambienceMood: 'office_hum',
        },
      },
      cameras: {
        wide_council: {
          pos: [0.0, 1.96, 6.85],
          lookAt: [0.0, 1.28, -0.35],
          fov: 38,
          framesSlots: ['actor_left', 'actor_center', 'actor_right', 'doorway', 'desk_surface', 'floor_front', 'wall_focus', 'window_vista', 'hand_prop_R'],
        },
        table_two_shot: {
          pos: [0.0, 1.66, 5.35],
          lookAt: [0.0, 1.24, -0.1],
          fov: 37,
          framesSlots: ['actor_left', 'actor_center', 'actor_right', 'desk_surface', 'floor_front', 'wall_focus', 'hand_prop_R'],
        },
        desk_focus: {
          pos: [0.1, 1.64, 4.55],
          lookAt: [0.05, 1.2, 0.15],
          fov: 37,
          framesSlots: ['actor_left', 'actor_center', 'actor_right', 'desk_surface', 'hand_prop_R'],
        },
        doorway_ambush: {
          pos: [-0.85, 1.72, 6.15],
          lookAt: [-0.85, 1.22, -0.45],
          fov: 38,
          framesSlots: ['doorway', 'actor_left', 'actor_center', 'actor_right', 'floor_front', 'desk_surface', 'hand_prop_R'],
        },
      },
    },
  },

  outdoor_terrain: {
    description: 'Windy coastal cliffside ridge and rugged terrain with muddy path, jagged boulders, distant pine trees, stone checkpoint arch, and sweeping lighthouse beacon.',
    tags: ['cliff', 'ridge', 'outdoor', 'terrain', 'mountain', 'rocks', 'mud', 'coast', 'wilderness', 'storm', 'forest', 'field'],
    baseProps: ['dark_rocks', 'muddy_ground', 'cliff_ridge', 'distant_pines', 'lighthouse_beacon'],
    groupProps: {
      cliff_rocks: ['dark_rocks', 'boulder_slab', 'cliff_ridge'],
      trail_arch: ['stone_arch', 'trail_gate'],
      coastal_vista: ['lighthouse_beacon', 'mountain_peaks', 'distant_pines'],
    },
    slots: {
      actor_left: { pos: [-1.4, 0, 0.15], defaultScale: 1, defaultFacing: 'right', mountType: 'world' },
      actor_center: { pos: [-0.25, 0, 0.15], defaultScale: 1, defaultFacing: 'right', mountType: 'world' },
      actor_right: { pos: [1.4, 0, 0.15], defaultScale: 1, defaultFacing: 'left', mountType: 'world' },
      doorway: { pos: [-2.85, 0, -1.05], defaultScale: 1, defaultFacing: 'right', mountType: 'world' },
      desk_surface: { pos: [1.55, 1.0, -0.45], defaultScale: 0.72, mountType: 'world' },
      floor_front: { pos: [0.65, 0.44, 0.65], defaultScale: 0.78, mountType: 'world' },
      wall_focus: { pos: [0.0, 2.2, -2.5], defaultScale: 1.0, mountType: 'world' },
      hand_prop_R: { ...DEFAULT_HAND_SLOT },
      window_vista: { pos: [2.2, 2.2, -3.2], defaultScale: 1.0, mountType: 'world' },
    },
    spec: {
      id: 'outdoor_terrain',
      kind: 'procedural_r3f',
      baseProps: ['dark_rocks', 'muddy_ground', 'cliff_ridge', 'distant_pines', 'lighthouse_beacon'],
      groupProps: {
        cliff_rocks: ['dark_rocks', 'boulder_slab', 'cliff_ridge'],
        trail_arch: ['stone_arch', 'trail_gate'],
        coastal_vista: ['lighthouse_beacon', 'mountain_peaks', 'distant_pines'],
      },
      states: {
        clear_day: {
          backdropLuminance: 'light',
          skyHex: ['#9AC8EA', '#D4E9F7'],
          wallTintHex: '#6F8B5C',
          ambientIntensity: 1.32,
          keyLightHex: '#FFF6DE',
          keyLightIntensity: 1.9,
          keyLightPos: [4.2, 7.5, 4.5],
          lampIntensity: 0,
          emeraldCoilIntensity: 0,
          godRayOpacity: 0.18,
          visibleGroups: ['cliff_rocks', 'trail_arch', 'coastal_vista'],
          hiddenGroups: [],
          weather: 'dust_motes',
          ambienceMood: 'outdoor_breeze',
        },
        dusk_ridge: {
          backdropLuminance: 'dark',
          skyHex: ['#342F4D', '#B66A4E'],
          wallTintHex: '#4E584A',
          ambientIntensity: 0.88,
          keyLightHex: '#FFC28A',
          keyLightIntensity: 1.4,
          keyLightPos: [-4.5, 4.8, 3.8],
          lampIntensity: 0.6,
          emeraldCoilIntensity: 0,
          godRayOpacity: 0.12,
          visibleGroups: ['cliff_rocks', 'trail_arch', 'coastal_vista'],
          hiddenGroups: [],
          weather: 'dust_motes',
          ambienceMood: 'outdoor_breeze',
        },
        storm_night: {
          backdropLuminance: 'dark',
          skyHex: ['#111B2B', '#1C2C42'],
          wallTintHex: '#35404D',
          ambientIntensity: 0.7,
          keyLightHex: '#9EC5EB',
          keyLightIntensity: 1.05,
          keyLightPos: [-2.8, 6.4, 4.6],
          lampIntensity: 1.45,
          emeraldCoilIntensity: 0,
          godRayOpacity: 0.1,
          visibleGroups: ['cliff_rocks', 'trail_arch', 'coastal_vista'],
          hiddenGroups: [],
          weather: 'rain',
          ambienceMood: 'outdoor_breeze',
        },
        snow_mountain: {
          backdropLuminance: 'dark',
          skyHex: ['#1F2D42', '#3A4F6B'],
          wallTintHex: '#CAD8E6',
          ambientIntensity: 0.92,
          keyLightHex: '#DCEBFF',
          keyLightIntensity: 1.32,
          keyLightPos: [-3.2, 6.6, 4.8],
          lampIntensity: 1.55,
          emeraldCoilIntensity: 0,
          godRayOpacity: 0.1,
          visibleGroups: ['cliff_rocks', 'coastal_vista'],
          hiddenGroups: ['trail_arch'],
          weather: 'snow',
          ambienceMood: 'outdoor_breeze',
        },
      },
      cameras: {
        wide_ridge: {
          pos: [0.0, 1.92, 6.85],
          lookAt: [0.0, 1.2, -0.3],
          fov: 38,
          framesSlots: ['actor_left', 'actor_center', 'actor_right', 'doorway', 'desk_surface', 'floor_front', 'wall_focus', 'window_vista', 'hand_prop_R'],
        },
        mcu_explorer: {
          pos: [0.1, 1.48, 4.85],
          lookAt: [0.1, 1.12, 0.25],
          fov: 37,
          framesSlots: ['actor_center', 'floor_front', 'wall_focus', 'hand_prop_R'],
        },
        low_hero_reveal: {
          pos: [0.2, 1.38, 4.55],
          lookAt: [0.2, 1.05, 0.35],
          fov: 38,
          framesSlots: ['actor_center', 'floor_front', 'hand_prop_R'],
        },
        ridge_two_shot: {
          pos: [0.0, 1.66, 5.55],
          lookAt: [0.0, 1.2, 0.0],
          fov: 37,
          framesSlots: ['actor_left', 'actor_center', 'actor_right', 'floor_front', 'desk_surface', 'hand_prop_R'],
        },
      },
    },
  },

  mind_space: {
    description: 'Stylized symbolic dreamscape / mind-space with luminous horizon, floating memory rings, and ethereal clouds for internal emotion, memory, or motive.',
    tags: ['mind', 'dream', 'memory', 'thought', 'imagination', 'abstract', 'vision', 'motive', 'fear'],
    baseProps: ['memory_rings', 'dream_clouds', 'horizon_plane'],
    groupProps: {
      memory_rings: ['memory_rings', 'floating_monoliths'],
      dream_clouds: ['dream_clouds'],
    },
    slots: {
      actor_left: { pos: [-1.35, 0, 0.0], defaultScale: 1, defaultFacing: 'right', mountType: 'world' },
      actor_center: { pos: [0.0, 0, 0.0], defaultScale: 1, defaultFacing: 'front', mountType: 'world' },
      actor_right: { pos: [1.35, 0, 0.0], defaultScale: 1, defaultFacing: 'left', mountType: 'world' },
      doorway: { pos: [-2.65, 0, -1.2], defaultScale: 1, defaultFacing: 'right', mountType: 'world' },
      desk_surface: { pos: [1.2, 1.18, 0.0], defaultScale: 0.78, mountType: 'world' },
      floor_front: { pos: [0.0, 0.55, 0.85], defaultScale: 0.78, mountType: 'world' },
      wall_focus: { pos: [0.0, 2.25, -2.2], defaultScale: 1.0, mountType: 'world' },
      hand_prop_R: { ...DEFAULT_HAND_SLOT },
      window_vista: { pos: [0.0, 2.4, -3.2], defaultScale: 1.0, mountType: 'world' },
    },
    spec: {
      id: 'mind_space',
      kind: 'procedural_r3f',
      baseProps: ['memory_rings', 'dream_clouds', 'horizon_plane'],
      groupProps: {
        memory_rings: ['memory_rings', 'floating_monoliths'],
        dream_clouds: ['dream_clouds'],
      },
      states: {
        lavender_dream: {
          backdropLuminance: 'light',
          skyHex: ['#DFD2F2', '#C5B3E6'],
          wallTintHex: '#D6C9EC',
          ambientIntensity: 1.35,
          keyLightHex: '#FFF6FF',
          keyLightIntensity: 1.5,
          keyLightPos: [2.5, 6.0, 4.5],
          lampIntensity: 0.4,
          emeraldCoilIntensity: 0,
          godRayOpacity: 0.14,
          visibleGroups: ['memory_rings', 'dream_clouds'],
          hiddenGroups: [],
          weather: 'dust_motes',
          ambienceMood: 'mind_drone',
        },
        obsidian_memory: {
          backdropLuminance: 'dark',
          skyHex: ['#17152B', '#28234A'],
          wallTintHex: '#252142',
          ambientIntensity: 0.82,
          keyLightHex: '#B6C4FF',
          keyLightIntensity: 1.2,
          keyLightPos: [-2.0, 5.5, 4.2],
          lampIntensity: 0.9,
          emeraldCoilIntensity: 0,
          godRayOpacity: 0.08,
          visibleGroups: ['memory_rings', 'dream_clouds'],
          hiddenGroups: [],
          weather: 'sparks',
          ambienceMood: 'mind_drone',
        },
      },
      cameras: {
        wide_mind: {
          pos: [0.0, 1.85, 6.5],
          lookAt: [0.0, 1.3, -0.3],
          fov: 38,
          framesSlots: ['actor_left', 'actor_center', 'actor_right', 'doorway', 'desk_surface', 'floor_front', 'wall_focus', 'window_vista', 'hand_prop_R'],
        },
        mcu_mind: {
          pos: [0.0, 1.5, 4.65],
          lookAt: [0.0, 1.2, 0.0],
          fov: 37,
          framesSlots: ['actor_center', 'floor_front', 'wall_focus', 'hand_prop_R'],
        },
      },
    },
  },

  doc_2d_stage: {
    description: 'Full-frame 2D kinetic document, newspaper headline, dossier, or stamped warrant stage.',
    tags: ['document', 'headline', 'newspaper', 'dossier', 'passport', 'warrant', 'bulletin', 'notes', 'parchment', 'diploma'],
    baseProps: ['kinetic_document'],
    groupProps: {},
    slots: {
      actor_left: { pos: [-1, 0, 0], defaultScale: 1, mountType: 'world' },
      actor_center: { pos: [0, 0, 0], defaultScale: 1, mountType: 'world' },
      actor_right: { pos: [1, 0, 0], defaultScale: 1, mountType: 'world' },
      doorway: { pos: [-2, 0, 0], defaultScale: 1, mountType: 'world' },
      desk_surface: { pos: [0, 0, 0], defaultScale: 1, mountType: 'world' },
      floor_front: { pos: [0, 0, 0], defaultScale: 1, mountType: 'world' },
      wall_focus: { pos: [0, 0, 0], defaultScale: 1, mountType: 'world' },
      hand_prop_R: { ...DEFAULT_HAND_SLOT },
      window_vista: { pos: [0, 0, 0], defaultScale: 1, mountType: 'world' },
    },
    spec: {
      id: 'doc_2d_stage',
      kind: '2d_document',
      baseProps: ['kinetic_document'],
      groupProps: {},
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
        bulletin_dark: {
          backdropLuminance: 'dark',
          skyHex: ['#1A2130', '#101520'],
          wallTintHex: '#1A2130',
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
          ambienceMood: 'office_hum',
        },
        dossier_light: {
          backdropLuminance: 'light',
          skyHex: ['#F2E6CE', '#DED0B4'],
          wallTintHex: '#F2E6CE',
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
          ambienceMood: 'office_hum',
        },
      },
      cameras: {
        flat_doc: {
          pos: [0, 0, 5],
          lookAt: [0, 0, 0],
          fov: 35,
          framesSlots: ['actor_center', 'desk_surface', 'wall_focus'],
        },
      },
    },
  },
};

export function getStageDefinition(setId: string): RegisteredStageDefinition | undefined {
  return STAGE_REGISTRY[setId];
}

export function resolveSlotSpec(
  setId: string,
  slotName: SpatialSlotName,
  overrideSet?: StageSetSpec
): StageSlotSpec {
  const customSlot = overrideSet?.slots?.[slotName];
  if (customSlot) return customSlot;
  const reg = STAGE_REGISTRY[setId];
  if (reg?.slots[slotName]) return reg.slots[slotName];
  return { pos: [0, 0, 0], defaultScale: 1, mountType: slotName === 'hand_prop_R' ? 'actor_hand_R' : 'world' };
}

export function resolveSlotPos(
  setId: string,
  slotName: SpatialSlotName,
  offset?: Vec3,
  overrideSet?: StageSetSpec
): Vec3 {
  const spec = resolveSlotSpec(setId, slotName, overrideSet);
  if (!offset) return [...spec.pos] as Vec3;
  return [spec.pos[0] + offset[0], spec.pos[1] + offset[1], spec.pos[2] + offset[2]];
}

/**
 * Returns all built-in stage prop IDs currently visible for a given setId + visibleGroups + hiddenGroups.
 */
export function getVisibleStageBuiltInProps(
  setId: string,
  visibleGroups: string[],
  hiddenGroups: string[],
  overrideSet?: StageSetSpec
): Set<string> {
  const out = new Set<string>();
  const reg = STAGE_REGISTRY[setId];
  const baseProps = overrideSet?.baseProps ?? reg?.baseProps ?? [];
  for (const p of baseProps) out.add(p);

  const groupProps = overrideSet?.groupProps ?? reg?.groupProps ?? {};
  for (const [grp, props] of Object.entries(groupProps)) {
    if (hiddenGroups.includes(grp)) continue;
    if (visibleGroups.length === 0 || visibleGroups.includes(grp)) {
      for (const p of props) out.add(p);
    }
  }
  return out;
}

/**
 * Returns a fresh clone of all built-in StageSetSpecs for embedding into an auto-directed EpisodeSpec.
 */
export function buildAllRegisteredSets(): Record<string, StageSetSpec> {
  const sets: Record<string, StageSetSpec> = {};
  for (const [id, def] of Object.entries(STAGE_REGISTRY)) {
    sets[id] = {
      ...JSON.parse(JSON.stringify(def.spec)),
      slots: JSON.parse(JSON.stringify(def.slots)),
      baseProps: [...def.baseProps],
      groupProps: JSON.parse(JSON.stringify(def.groupProps)),
    };
  }
  return sets;
}

/**
 * Compact JSON manifest passed to the Script Director (both Gemini Flash and offline mode)
 * so every shot chooses strictly from registered stages, states, cameras, and slots.
 */
export function buildDirectorStageManifest() {
  return Object.entries(STAGE_REGISTRY).map(([id, def]) => ({
    id,
    kind: def.spec.kind,
    description: def.description,
    tags: def.tags,
    states: Object.entries(def.spec.states).map(([stateName, st]) => ({
      name: stateName,
      backdropLuminance: st.backdropLuminance,
      weather: st.weather,
    })),
    cameras: Object.entries(def.spec.cameras).map(([camName, cam]) => ({
      name: camName,
      framesSlots: cam.framesSlots ?? Object.keys(def.slots),
    })),
    slots: Object.keys(def.slots),
    builtInProps: [...new Set([...def.baseProps, ...Object.values(def.groupProps).flat()])],
  }));
}
