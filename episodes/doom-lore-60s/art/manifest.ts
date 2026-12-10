import type { SceneArtJob } from '../../../src/art/sceneArtGenerator';

const STYLE_LOCK =
  'STYLE LOCK: Exact lineless flat-shaded 2D/2.5D geometric paper-cutout cartoon illustration matching the attached Style Bible references. Crisp matte flat vector shapes, NO black comic outlines, soft subtle ambient shading and warm matte lighting, rich multi-depth foreground framing + detailed midground architecture/props + deep atmospheric background. ZERO photorealism, ZERO painterly brushstrokes, ZERO 3D glossy PBR metal, ZERO text, ZERO letters, ZERO numbers, ZERO watermarks.';

const STYLE_CAMP = 'episodes/doom-lore-60s/art/style_bible/style_01_camp_chars.png';
const STYLE_TOWN = 'episodes/doom-lore-60s/art/style_bible/style_03_town_arch.png';
const STYLE_LAB = 'episodes/doom-lore-60s/art/style_bible/style_04_lab_portal.png';
const STYLE_STUDENT = 'episodes/doom-lore-60s/art/style_bible/style_05_victor_student.png';

const CHAR_ARMORED = 'episodes/doom-lore-60s/art/chars/armored_doom.png';
const CHAR_CHILD = 'episodes/doom-lore-60s/art/chars/victor_child.png';
const CHAR_STUDENT = 'episodes/doom-lore-60s/art/chars/victor_student.png';
const CHAR_WERNER = 'episodes/doom-lore-60s/art/chars/werner.png';
const CHAR_CYNTHIA = 'episodes/doom-lore-60s/art/chars/cynthia.png';

const SCENE = (name: string) => `episodes/doom-lore-60s/art/scenes/${name}.png`;

/**
 * Complete Style-Locked Character + 21-Scene Art Manifest for `doom-lore-60s` Phase 2C.
 * Ordered with Location Masters & Frame A parents first so dependent shots condition directly on them.
 */
export function buildDoomV2ArtManifest(): SceneArtJob[] {
  return [
    // =========================================================================
    // CHARACTER REFERENCE SHEETS (4 already cached & verified; armored_doom remaining)
    // =========================================================================
    {
      id: 'char_victor_child',
      outputPath: CHAR_CHILD,
      mirrorToPublic: false,
      referenceImagePaths: [STYLE_CAMP, STYLE_STUDENT],
      prompt: `${STYLE_LOCK} Character reference sheet on plain warm-neutral light grey studio backdrop (#E6E4DF), front & three-quarter full-body poses of an 8-year-old boy with messy chestnut-brown hair, big white oval cartoon eyes, cream tunic, fur-trimmed olive winter vest/coat, brown scarf, dark trousers, leather boots.`,
    },
    {
      id: 'char_victor_student',
      outputPath: CHAR_STUDENT,
      mirrorToPublic: false,
      referenceImagePaths: [STYLE_STUDENT, STYLE_LAB],
      prompt: `${STYLE_LOCK} Character reference sheet on plain warm-neutral light grey studio backdrop (#E6E4DF), front & three-quarter full-body poses of a college-aged young man with neat dark-brown side-swept hair, sharp dark brows, open olive-green casual jacket over slate-blue crewneck shirt, charcoal trousers, dark loafers.`,
    },
    {
      id: 'char_werner',
      outputPath: CHAR_WERNER,
      mirrorToPublic: false,
      referenceImagePaths: [STYLE_CAMP, STYLE_TOWN],
      prompt: `${STYLE_LOCK} Character reference sheet on plain warm-neutral light grey studio backdrop (#E6E4DF), front & three-quarter full-body poses of a kind bearded Romani healer in a chestnut-brown woolen winter coat, cream shirt, faded burgundy scarf, holding a weathered wooden apothecary medicine box.`,
    },
    {
      id: 'char_cynthia',
      outputPath: CHAR_CYNTHIA,
      mirrorToPublic: false,
      referenceImagePaths: [STYLE_CAMP, STYLE_TOWN],
      prompt: `${STYLE_LOCK} Character reference sheet on plain warm-neutral light grey studio backdrop (#E6E4DF), front & three-quarter full-body poses of a fierce Romani mystic woman with long dark hair, burgundy headscarf, gold hoop earrings, dark plum-violet gold-trimmed shawl, cream peasant blouse, crimson skirt with gold hem.`,
    },
    {
      id: 'char_armored_doom',
      outputPath: CHAR_ARMORED,
      mirrorToPublic: false,
      referenceImagePaths: [STYLE_CAMP, CHAR_STUDENT],
      prompt: `${STYLE_LOCK} Character reference sheet on a plain warm-neutral light grey studio backdrop (#E6E4DF) showing two full-body poses side-by-side (Front Heroic Pose and Three-Quarter Commanding Pose) of a stylized cartoon armored dark monarch with compact cartoon proportions matching the attached references. Deep forest-emerald hooded cloak draped heavily over the shoulders, two large round gold cloak clasps joined by a draped gold chest chain, emerald tunic with jagged hem, brown leather belt with rectangular gold buckle, segmented matte silver-grey armored sleeves, gauntlets, legs, and boots. Riveted matte cold-steel face mask with dark angled rectangular eye cutouts, small pale glowing eye dots, metal brow ridge, tiny corner rivets, and rectangular slatted iron mouth grille.`,
    },

    // =========================================================================
    // ACT 1: THRONE HALL & POWERS (S1..S7)
    // =========================================================================
    {
      id: 'S1',
      outputPath: SCENE('S1_throne_hall'),
      referenceImagePaths: [STYLE_TOWN, STYLE_CAMP],
      prompt: `${STYLE_LOCK} LOCATION MASTER — GRAND CELESTIAL MARBLE THRONE HALL (EMPTY THRONE). Wide monumental symmetrical shot of a towering grand marble throne hall perched high above space. Foreground framing: massive fluted pale-marble pillars on left and right edges with ornate wrought-iron sconces casting soft emerald-teal and warm torchlight. Midground centerpiece: stepped dark-marble dais leading up to an imposing, monumental jagged dark-iron throne centered dramatically in frame (empty, no person sitting on it yet), flanked by emerald-and-gold tapestries. Deep atmospheric background: vast arched open colonnade overlooking a fractured glowing cosmic planet broken into floating tectonic plates surrounded by a deep indigo-violet nebula and twinkling starfield.`,
    },
    {
      id: 'S2',
      outputPath: SCENE('S2_doom_enthroned'),
      referenceImagePaths: [SCENE('S1_throne_hall'), CHAR_ARMORED],
      prompt: `${STYLE_LOCK} Heroic medium shot inside the EXACT SAME celestial marble throne hall and dark jagged stone-and-iron throne from the attached Location Master. Seated regally on the throne slightly right of center (leaving open atmospheric pillar space on the upper-left for a title overlay) is the cartoon fantasy armored ruler from the attached character sheet, wearing his green hooded cloak and silver medieval knight armor, hands resting calmly on the throne armrests. Fluted marble pillars and glowing teal-emerald wall sconces frame left and right; the starry fractured planet glows behind the tall throne arch.`,
    },
    {
      id: 'S3',
      outputPath: SCENE('S3_robot_armies'),
      referenceImagePaths: [STYLE_TOWN, CHAR_ARMORED],
      prompt: `${STYLE_LOCK} Sweeping wide cinematic shot of a massive industrial gothic stone citadel courtyard under stormy twilight skies. Foreground left steps: the emerald-cloaked iron-masked armored monarch from the character sheet standing commandingly with right armored arm raised forward, framed by dark carved stone parapet walls and emerald fortress banners. Midground & deep background: vast geometric marching ranks of dozens of full-scale matte-steel armored robot sentinels (matching the monarch's riveted steel aesthetic with glowing emerald eyes and green chest cores) standing in disciplined military formation stretching across the stone plaza toward towering industrial smokestacks and castle spires.`,
    },
    {
      id: 'S4',
      outputPath: SCENE('S4_ancient_magic'),
      referenceImagePaths: [SCENE('S1_throne_hall'), CHAR_ARMORED],
      prompt: `${STYLE_LOCK} Dramatic medium-wide shot inside a vaulted gothic stone chamber with carved stone arches framing the foreground and ancient wall sconces. Centered in frame, the emerald-cloaked iron-masked armored monarch raises both silver gauntleted hands wide apart, weaving brilliant swirling emerald-green geometric arcane rune circles, glowing mystical sigils, and crackling bright green energy arcs between his palms that cast vivid green rim lighting across the carved medieval stonework and floating ancient stone slabs.`,
    },
    {
      id: 'S5',
      outputPath: SCENE('S5_kingdom_balcony'),
      referenceImagePaths: [STYLE_TOWN, CHAR_ARMORED],
      prompt: `${STYLE_LOCK} Dramatic high-angle wide vista from an elevated gothic stone castle balcony framed by carved stone crenellations and fluttering emerald-and-gold banners in the foreground. Foreground right-of-center silhouette (seen from behind in three-quarter rear view): the imposing emerald-cloaked armored monarch gripping the snowy stone balustrade. Midground & deep atmospheric background: a sprawling, snow-dusted Eastern European medieval kingdom sprawling across a misty mountain valley — hundreds of timbered rooftops, gothic bell towers, winding cobblestone streets, glowing amber window lights, and emerald-gold castle banners beneath dramatic dusk-blue mountain peaks.`,
    },
    {
      id: 'S6_a',
      outputPath: SCENE('S6_dream_snap_a'),
      referenceImagePaths: [STYLE_CAMP, CHAR_STUDENT, CHAR_ARMORED],
      prompt: `${STYLE_LOCK} FRAME A (BEFORE SNAP) — Dreamlike pastel fantasy medium-closeup floating amidst soft fluffy pastel lavender-violet clouds and glowing matte-gold stars (soft bright luminous lavender sky background). Centered in frame is the adult unmasked version of the dark-haired man from the character sheet wearing the emerald hooded cloak (hood lowered) with gold clasps and silver armor shoulders. He has a distinct diagonal pinkish-crimson facial scar across his left cheek, a solemn yearning expression, and holds his right silver-gauntleted hand raised in front of him poised to snap his fingers, with a faint warm gold shimmer around his fingertips.`,
    },
    {
      id: 'S6_b',
      outputPath: SCENE('S6_dream_snap_b'),
      referenceImagePaths: [SCENE('S6_dream_snap_a'), CHAR_STUDENT],
      prompt: `${STYLE_LOCK} FRAME B (EXACT IMAGE EDIT OF FRAME A — AFTER SNAP). Preserve the EXACT same camera angle, exact same pastel lavender clouds, gold stars, emerald cloak, silver armor, and character position as Frame A. ONLY change: the diagonal facial scar on his cheek is 100% COMPLETELY ERASED leaving smooth unblemished skin, his expression transforms into a serene confident warm smile, and his raised right hand has just snapped with a burst of warm golden sparkles radiating gently from his fingertips.`,
    },
    {
      id: 'S7',
      outputPath: SCENE('S7_mask_rugpull'),
      referenceImagePaths: [SCENE('S2_doom_enthroned'), CHAR_ARMORED],
      prompt: `${STYLE_LOCK} Stark dramatic shadowed close-up inside the dim throne hall: a tight head-and-shoulders framing of the hooded armored cartoon knight from the attached character sheet, face deeply shadowed with cool slate-blue rim light along one side of his grey helmet visor and intense pale glowing eyes looking straight ahead. Dark shadowed marble archways behind him.`,
    },

    // =========================================================================
    // ACT 2: LATVERIA WINTER CAMP & PARENTS (S8..S12)
    // =========================================================================
    {
      id: 'S8',
      outputPath: SCENE('S8_latveria_camp'),
      referenceImagePaths: [STYLE_CAMP],
      prompt: `${STYLE_LOCK} LOCATION MASTER — SNOWY CARPATHIAN MOUNTAIN CAMP AT NIGHT. Lush wide winter night establishing shot of a secluded Romani encampment nestled in a deep snowy Carpathian pine forest. Foreground framing: snow-laden dark pine boughs arching in from the left and right edges. Midground: richly decorated colorful painted wooden Romani wagons with spoked wheels and carved trim, several warm amber-lit canvas tents pitched in the deep snow, wooden crates, and a bright crackling central campfire surrounded by flat stones sending soft warm orange light across the snow. Deep atmospheric background: layered snow-covered pine ridges rising toward sharp geometric snow-capped mountain peaks under a deep starry indigo winter night sky.`,
    },
    {
      id: 'S9a',
      outputPath: SCENE('S9a_gothic_castle'),
      referenceImagePaths: [STYLE_CAMP, STYLE_TOWN],
      prompt: `${STYLE_LOCK} Dramatic sweeping low-angle exterior shot of a towering, forbidding dark-stone gothic fortress castle perched high atop a jagged snow-covered mountain peak under a giant pale luminous full moon and swirling winter clouds. Foreground framing: dark snow-dusted evergreen tree silhouettes and rocky cliffs. Midground & hero focal point: massive medieval stone castle ramparts, spiked gothic spires, arched battlements, and tiny cold amber slit windows looming high above the valley.`,
    },
    {
      id: 'S9b',
      outputPath: SCENE('S9b_freezing_tent'),
      referenceImagePaths: [SCENE('S8_latveria_camp'), CHAR_CHILD],
      prompt: `${STYLE_LOCK} Sharp parallel contrast medium-wide shot inside the EXACT SAME snowy winter night camp from the Location Master. Foreground snowdrifts and pine needles frame the bottom edges. Center-right midground: a humble, weathered, snow-covered triangular canvas tent patched with cloth, glowing faintly from a small hanging lantern inside its parted canvas flap. Bundled right beside the tent entrance in the cold wind stands the 8-year-old boy from the child character sheet (olive fur-trimmed winter coat, brown scarf, messy chestnut hair, determined somber eyes), positioned cleanly slightly right of center so the upper-left dark snowy sky is open for a white graphic label.`,
    },
    {
      id: 'S10',
      outputPath: SCENE('S10_werner_healer'),
      referenceImagePaths: [SCENE('S8_latveria_camp'), CHAR_WERNER, CHAR_CHILD],
      prompt: `${STYLE_LOCK} Warm firelit medium shot inside the snowy winter night camp from the Location Master, with painted wooden Romani wagons, glowing tents, and crackling campfire in the midground/background. Center-left (positioned cleanly so the upper-left sky/tent edge has clear dark space for a label): the gentle bearded healer from the Werner character sheet (brown woolen coat, burgundy scarf, warm kind smile) kneeling slightly while holding an open weathered wooden apothecary medicine box packed with tiny colorful glass potion vials, dried herbs, and rolled bandages. Standing right beside him on the right looking up admiringly is the 8-year-old boy from the child character sheet.`,
    },
    {
      id: 'S11',
      outputPath: SCENE('S11_cynthia_demon'),
      referenceImagePaths: [SCENE('S8_latveria_camp'), CHAR_CYNTHIA],
      prompt: `${STYLE_LOCK} LOCATION MASTER — DARK SNOWY PINE CLEARING RITUAL. Dramatic medium-wide winter night shot in a dark secluded snowy pine forest clearing ringed by snow-covered evergreens. Flickering white ritual candles and a large glowing crimson-red geometric rune circle are etched into the snow across the ground. Left-of-center (with clean dark pine-shadow space to her upper-left for a white callout label): the fierce mystic woman from the Cynthia character sheet (burgundy headscarf, plum-violet gold-trimmed shawl, crimson skirt, intense determined expression) standing boldly with hands outstretched. Right side towering high above the crimson rune circle: a massive, menacing horned crimson demon silhouette (sharp geometric cartoon horns, glowing yellow-gold slanted eyes, rising from roaring orange-red hellfire flames).`,
    },
    {
      id: 'S12_a',
      outputPath: SCENE('S12_hellfire_a'),
      referenceImagePaths: [SCENE('S11_cynthia_demon'), CHAR_CYNTHIA, CHAR_CHILD],
      prompt: `${STYLE_LOCK} FRAME A (MOMENT HELLFIRE ERUPTS) — Same dark snowy pine clearing from the ritual Location Master, pulled back slightly to a dramatic wide action shot. Center-left midground: the mystic woman from the Cynthia character sheet caught inside a rising spiral of blazing crimson-and-orange hellfire flames as the horned demon shadow looms above the glowing red rune circle. Foreground right: the 8-year-old boy from the child character sheet lunging desperately forward through the snow with both arms reaching toward his mother, terrified wide eyes.`,
    },
    {
      id: 'S12_b',
      outputPath: SCENE('S12_hellfire_b'),
      referenceImagePaths: [SCENE('S12_hellfire_a'), CHAR_CYNTHIA, CHAR_CHILD],
      prompt: `${STYLE_LOCK} FRAME B (EXACT IMAGE EDIT OF FRAME A — HELLFIRE VORTEX ENGULFS HER SOUL). Preserve the EXACT same snowy pine clearing, camera angle, and foreground boy reaching forward in despair from Frame A. Change the center-left ritual circle into a massive, roaring towering vortex of blazing crimson-orange hellfire and swirling dark smoke engulfing the luminous translucent glowing silhouette of the mother being lifted skyward into the fiery maelstrom as glowing embers scatter across the snow.`,
    },

    // =========================================================================
    // ACT 3: 1950s UNIVERSITY LAB & ACCIDENT (S13, S15; S14 & S16 are 2D Kinetic Docs)
    // =========================================================================
    {
      id: 'S13',
      outputPath: SCENE('S13_university_lab'),
      referenceImagePaths: [STYLE_LAB, STYLE_STUDENT, CHAR_STUDENT],
      prompt: `${STYLE_LOCK} LOCATION MASTER — CLUTTERED 1950s AMERICAN UNIVERSITY DORM-LAB. Rich, warm, lived-in medium-wide interior shot of a wood-paneled 1950s university physics dormitory laboratory. Foreground framing: wooden lab table edge with glass Erlenmeyer flasks, brass calipers, and rolled blue schematic tubes. Midground centerpiece: at a cluttered mahogany desk lit by a glowing green banker's desk lamp, the college-aged young man from the student character sheet (neat dark swept hair, olive open jacket over slate-blue shirt, unscarred face, intense focused expression) leans forward sketching intricate circular portal blueprints with a fountain pen. Right midground: towering prototype dimensional machine made of stacked copper Tesla coils, analog brass pressure dials, glowing vacuum tubes, and a circular riveted metal ring (matching the lab aesthetic of the reference). Background: packed wooden bookshelves, chalkboards covered in neat geometric diagrams (NO readable words!), and a tall leaded-glass Gothic university window streaming warm afternoon sunbeams.`,
    },
    {
      id: 'S15_a',
      outputPath: SCENE('S15_lab_blast_a'),
      referenceImagePaths: [SCENE('S13_university_lab'), STYLE_LAB, CHAR_STUDENT],
      prompt: `${STYLE_LOCK} FRAME A (MOMENT BEFORE DETONATION) — Same cluttered 1950s American university lab from the Location Master, now at dark stormy night. The towering copper-coil portal machine on the right is overloading violently with blinding crackling emerald-green lightning arcs and an unstable blazing emerald plasma core illuminating the entire wood-paneled room. Center-left: the college-aged young man from the student character sheet stands wide-eyed raising his hands defensively as papers and notebooks begin flying off his mahogany desk.`,
    },
    {
      id: 'S15_b',
      outputPath: SCENE('S15_lab_blast_b'),
      referenceImagePaths: [SCENE('S15_lab_blast_a'), CHAR_STUDENT],
      prompt: `${STYLE_LOCK} FRAME B (EXACT IMAGE EDIT OF FRAME A — SHATTERED SMOKING AFTERMATH & SCAR). Preserve the EXACT same 1950s university lab room layout and camera angle from Frame A. Now the copper-coil portal machine on the right is blasted apart, bent, smoking, and sparking; the mahogany desk is overturned with shattered glass flasks, splintered wood, cracked leaded windowpanes, scattered singed blueprints, and thick billowing flat-shaded grey cartoon smoke clouds filling the air. Center-left: the young man from the student character sheet recoils backward gripping near his face — his hair tousled and singed, his olive jacket dusty with soot, and a stark fresh diagonal crimson scar visible across his cheek.`,
    },

    // =========================================================================
    // ACT 4: MARCH HOME, DOOMSTADT & FINALE (S17..S19)
    // =========================================================================
    {
      id: 'S17',
      outputPath: SCENE('S17_march_home'),
      referenceImagePaths: [STYLE_CAMP, STYLE_TOWN, CHAR_STUDENT],
      prompt: `${STYLE_LOCK} Moody atmospheric dusk wide tracking shot of a winding snow-lined cobblestone mountain road curving through dark Carpathian pine forests toward a distant towering gothic stone fortress perched on snowy cliffs under a brooding amber-and-indigo twilight sky. Foreground framing: crooked dark pine branches and snow-topped stone milestones along the roadside. Center-left midground striding resolutely forward along the snowy road: the scarred young man from the student character sheet (now wrapped in a heavy dark forest-green hooded travel cloak pulled over his shoulders, hood back enough to show his grim furrowed brow and fresh diagonal facial scar, leather winter boots crunching through snow).`,
    },
    {
      id: 'S18',
      outputPath: SCENE('S18_doomstadt_plaza'),
      referenceImagePaths: [STYLE_TOWN, CHAR_ARMORED],
      prompt: `${STYLE_LOCK} Grand sweeping dusk shot of a majestic Eastern European medieval stone capital plaza framed by massive carved stone entrance archways and flickering wrought-iron streetlamps in the foreground. Midground & background: half-timbered gothic town buildings, steep gabled roofs dusted with snow, cathedral bell tower, stone cobblestone square, and tall fluttering emerald-green and gold banners hanging cleanly from stone colonnades (strictly NO text or letters on banners — only geometric gold crests!). Standing tall and victorious at center-left of the plaza steps: the armored monarch from the armored character sheet in his billowing emerald hooded cloak, gold clasps, silver armor, and cold steel iron mask overlooking his conquered capital. Leave clean atmospheric dusk sky in the upper-right for a code-native plaque overlay.`,
    },
    {
      id: 'S19',
      outputPath: SCENE('S19_throne_finale'),
      referenceImagePaths: [SCENE('S1_throne_hall'), SCENE('S2_doom_enthroned'), CHAR_ARMORED],
      prompt: `${STYLE_LOCK} MONUMENTAL FINALE WIDE SHOT returning to the EXACT SAME grand celestial marble throne hall from the attached Location Master. Framed symmetrically by soaring carved marble pillars, glowing emerald torch sconces, and emerald-gold tapestries, the hooded armored fantasy ruler from the attached character sheet sits enthroned in full commanding majesty upon the jagged throne on the stepped dais, with subtle emerald arcane sparkles glowing gently around his gauntleted hand on the armrest and the vast fractured cosmic planet shining through the grand marble arch behind him.`,
    },
  ];
}
