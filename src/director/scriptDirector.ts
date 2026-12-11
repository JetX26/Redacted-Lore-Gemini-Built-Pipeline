import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_FPS,
  EpisodeSpecSchema,
  type CharacterRigSpec,
  type EpisodeMusicCueDef,
  type EpisodeSpec,
  type OverlaySpec,
  type PuppetPose,
  type SfxEventSpec,
  type ShotActorSpec,
  type ShotPropSpec,
  type ShotSpec,
  type SpatialSlotName,
  type VfxEventSpec,
} from '../schema/episode';
import { parseAnnotatedScript } from '../compiler/anchorParser';
import {
  STAGE_REGISTRY,
  buildAllRegisteredSets,
  buildDirectorStageManifest,
} from '../remotion/sets/stageRegistry';
import { buildAutoCharacterVariant } from './assetResolver';
import { WorldStateLedger, isPersistentStateVariant } from './worldStateLedger';

export interface DirectScriptOptions {
  rawScript: string;
  episodeId?: string;
  title?: string;
  rootDir: string;
  offline?: boolean;
  geminiApiKey?: string;
  geminiModel?: string;
}

export interface DirectScriptResult {
  episode: EpisodeSpec;
  directorMode: 'gemini_live' | 'offline_deterministic';
  beatCount: number;
  avgWordsPerBeat: number;
}

interface CharacterIdentity {
  id: string;
  displayName: string;
  aliases: string[];
  defaultVariant: string;
  genderHint: 'female' | 'male' | 'neutral';
}

const PLACE_SUFFIXES = new Set([
  'street',
  'avenue',
  'road',
  'lane',
  'alley',
  'square',
  'chamber',
  'hall',
  'room',
  'building',
  'university',
  'harbor',
  'vault',
  'bridge',
  'ridge',
  'cliff',
  'city',
  'tower',
  'missing',
  'council',
  'district',
]);

const TITLE_PREFIXES = new Set([
  'inspector',
  'detective',
  'councilor',
  'doctor',
  'dr',
  'professor',
  'captain',
  'agent',
  'officer',
  'lord',
  'lady',
  'mayor',
  'dean',
  'general',
  'director',
]);

const STOP_CAPS = new Set([
  'The',
  'A',
  'An',
  'In',
  'Inside',
  'Outside',
  'On',
  'At',
  'By',
  'From',
  'To',
  'Through',
  'High',
  'Low',
  'Suddenly',
  'Then',
  'After',
  'Before',
  'Rain',
  'Snow',
  'Wind',
  'Wiping',
  'Standing',
  'Walking',
  'Running',
  'Holding',
  'Looking',
  'Breaking',
  'Harbor',
  'Vault',
  'Missing',
  'Alder',
  'Street',
  'Council',
  'Chamber',
  'Midnight',
  'They',
  'She',
  'He',
  'It',
  'His',
  'Her',
  'There',
  'When',
  'While',
  'As',
]);

function loadDotEnv(rootDir: string): Record<string, string> {
  const envPath = path.join(rootDir, '.env');
  const vars: Record<string, string> = {};
  if (!fs.existsSync(envPath)) return vars;
  for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    vars[key] = val;
  }
  return vars;
}

function toSnakeId(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

/**
 * Slices raw narration prose into 6-12 word visual beats cleanly without dropping or mutating
 * any characters of the original narration text.
 */
function sliceProseIntoVisualBeats(rawScript: string): string[] {
  const normalized = rawScript.replace(/\s+/g, ' ').trim();
  const sentences = normalized.match(/[^.!?]+[.!?]+|[^.!?]+$/g)?.map((s) => s.trim()).filter(Boolean) ?? [
    normalized,
  ];

  const beats: string[] = [];

  for (const sentence of sentences) {
    const wc = countWords(sentence);
    if (wc <= 13) {
      beats.push(sentence);
      continue;
    }

    // Try splitting long sentences at natural clause boundaries while keeping each beat >= 6 words
    const splitCandidates: number[] = [];
    const patterns = [
      /,\s+(?=and\s|but\s|while\s|leaving\s|clutching\s|holding\s|she\s|he\s|they\s|[A-Z][a-z]+\s)/g,
      /\s+(?=and\s+(?:pointed|burst|slammed|grabbed|pulled|raised|stepped|froze|unlocked|threw|warned|hurried|dropped))/gi,
      /\s+(?=slammed|handed|pointed|burst|raised|unlocked)/gi,
      /—/g,
      /;\s+/g,
    ];

    for (const rx of patterns) {
      for (const m of sentence.matchAll(rx)) {
        if (m.index !== undefined) {
          const splitAt = m[0].startsWith(',') || m[0].startsWith(';') ? m.index + m[0].length : m.index;
          splitCandidates.push(splitAt);
        }
      }
    }

    splitCandidates.sort((a, b) => a - b);

    // Greedily pick split point(s) producing 6-12 word chunks
    const chunks: string[] = [];
    let cursor = 0;
    while (cursor < sentence.length) {
      const rem = sentence.slice(cursor).trim();
      if (countWords(rem) <= 13) {
        chunks.push(rem);
        break;
      }

      // Find candidate closest to ~8 words from cursor where both left >= 6 words and right >= 6 words
      let bestSplit = -1;
      let bestScore = Infinity;
      for (const idx of splitCandidates) {
        if (idx <= cursor) continue;
        const left = sentence.slice(cursor, idx).trim();
        const right = sentence.slice(idx).trim();
        const lw = countWords(left);
        const rw = countWords(right);
        if (lw >= 6 && rw >= 6) {
          const score = Math.abs(lw - 8.5);
          if (score < bestScore) {
            bestScore = score;
            bestSplit = idx;
          }
        }
      }

      if (bestSplit > cursor) {
        chunks.push(sentence.slice(cursor, bestSplit).trim());
        cursor = bestSplit;
      } else {
        // Fallback: split cleanly near midpoint
        const words = rem.split(/\s+/);
        const mid = Math.ceil(words.length / 2);
        chunks.push(words.slice(0, mid).join(' '));
        chunks.push(words.slice(mid).join(' '));
        break;
      }
    }

    for (const c of chunks) {
      if (c) beats.push(c);
    }
  }

  return beats;
}

/**
 * Extracts recurring character entities from arbitrary English prose.
 */
function extractCharactersFromProse(rawScript: string): CharacterIdentity[] {
  const identities: CharacterIdentity[] = [];
  const byAlias = new Map<string, CharacterIdentity>();

  const register = (fullName: string, titlePrefix?: string) => {
    const clean = fullName.replace(/['’]s$/i, '').trim();
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length === 0) return;
    if (parts.some((p) => PLACE_SUFFIXES.has(p.toLowerCase()))) return;
    if (parts.length === 1 && STOP_CAPS.has(parts[0])) return;

    const existing = parts.map((p) => byAlias.get(p.toLowerCase())).find(Boolean);
    if (existing) {
      for (const p of parts) {
        const lower = p.toLowerCase();
        if (!existing.aliases.includes(lower)) existing.aliases.push(lower);
        byAlias.set(lower, existing);
      }
      if (!existing.aliases.includes(clean.toLowerCase())) {
        existing.aliases.push(clean.toLowerCase());
      }
      return;
    }

    const displayName = titlePrefix ? `${titlePrefix.toLowerCase()} ${clean.toLowerCase()}` : clean.toLowerCase();
    const id = toSnakeId(clean);
    const defaultVariant = titlePrefix && /councilor|mayor|dean|director/i.test(titlePrefix)
      ? 'official'
      : 'investigator';
    const femaleHint = /\b(mara|elena|clara|sarah|anna|maya|nora|lydia|sylvia)\b/i.test(clean);
    const maleHint = /\b(thorne|victor|reed|arthur|marcus|julian|henry|erik)\b/i.test(clean);

    const ident: CharacterIdentity = {
      id,
      displayName: titlePrefix && /councilor/i.test(titlePrefix) ? displayName : clean.toLowerCase(),
      aliases: [clean.toLowerCase(), ...parts.map((p) => p.toLowerCase())],
      defaultVariant,
      genderHint: femaleHint ? 'female' : maleHint ? 'male' : 'neutral',
    };
    identities.push(ident);
    for (const a of ident.aliases) byAlias.set(a, ident);
  };

  // Pass 1: Titled names (e.g. "Inspector Mara Voss", "Councilor Thorne")
  const titledRx =
    /\b(Inspector|Detective|Councilor|Doctor|Professor|Captain|Agent|Officer|Mayor|Dean|General|Director)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/g;
  for (const m of rawScript.matchAll(titledRx)) {
    register(m[2], m[1]);
  }

  // Pass 2: Standalone capitalized names that aren't sentence-initial stop words or places
  const capPairRx = /\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\b/g;
  for (const m of rawScript.matchAll(capPairRx)) {
    const phrase = m[1];
    const words = phrase.split(/\s+/);
    if (words.some((w) => TITLE_PREFIXES.has(w.toLowerCase()) || PLACE_SUFFIXES.has(w.toLowerCase()))) {
      continue;
    }
    if (words.every((w) => STOP_CAPS.has(w))) continue;
    // Require either multi-word person name or already-known alias or possessive/verb subject
    if (words.length >= 2 || byAlias.has(phrase.toLowerCase())) {
      register(phrase);
    }
  }

  if (identities.length === 0) {
    identities.push({
      id: 'protagonist',
      displayName: 'protagonist',
      aliases: ['protagonist', 'she', 'he'],
      defaultVariant: 'default',
      genderHint: 'neutral',
    });
  }

  return identities;
}

interface ExtractedPropMention {
  propId: string;
  matchedWord: string;
  rawPhrase: string;
  isBuiltInMap?: boolean;
}

const CONCRETE_PROP_NOUNS = [
  'compass',
  'ledger',
  'key',
  'canister',
  'lantern',
  'chest',
  'briefcase',
  'satchel',
  'vial',
  'flask',
  'badge',
  'monocle',
  'headset',
  'medallion',
  'radio',
  'telescope',
  'scroll',
  'sword',
  'wrench',
  'umbrella',
  'crate',
  'trunk',
  'journal',
  'diary',
  'dossier',
  'bottle',
  'crown',
  'mask',
  'helmet',
  'watch',
  'coin',
  'bell',
  'box',
];

const ADJ_STRIP = new Set(['a', 'an', 'the', 'her', 'his', 'notched', 'rigged', 'oil', 'sunken', 'tarnished', 'old', 'new', 'heavy', 'small', 'large', 'dark', 'bright', 'flickering']);

function extractPropsFromBeat(beat: string): ExtractedPropMention[] {
  const found: ExtractedPropMention[] = [];
  const seen = new Set<string>();

  // Check built-in harbor wall map reference
  if (/\b(harbor\s+wall\s+map|wall\s+map)\b/i.test(beat)) {
    found.push({
      propId: 'harbor_wall_map',
      matchedWord: 'map',
      rawPhrase: 'harbor wall map',
      isBuiltInMap: true,
    });
    seen.add('harbor_wall_map');
  }

  const nounAlt = CONCRETE_PROP_NOUNS.join('|');
  const rx = new RegExp(
    `\\b(?:a|an|the|her|his)?\\s*((?:[a-z-]+\\s+){0,2})(${nounAlt})\\b`,
    'gi'
  );

  for (const m of beat.matchAll(rx)) {
    const noun = m[2].toLowerCase();
    const adjs = (m[1] ?? '')
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w && !ADJ_STRIP.has(w) && /^[a-z]+$/.test(w));
    // Keep up to 2 distinctive material/color adjectives (e.g. "brass compass", "crimson cipher ledger", "silver key", "smoke canister", "storm lantern", "iron chest")
    const keptAdjs = adjs.slice(-2);
    const propId = toSnakeId([...keptAdjs, noun].join('_'));
    if (!propId || seen.has(propId)) continue;
    seen.add(propId);
    found.push({
      propId,
      matchedWord: m[2],
      rawPhrase: `${(m[1] ?? '').trim()} ${m[2]}`.trim(),
    });
  }

  return found;
}

function detectStageForBeat(beat: string, currentSetId: string): string {
  const lower = beat.toLowerCase();
  if (/(breaking\s+news|news\s+bulletin|headline|front\s+page|warrant|passport|official\s+dispatch)/i.test(lower)) {
    return 'doc_2d_stage';
  }
  if (/(cliff|cliffside|ridge|rocks|mud|mountain|forest|wilderness|coast|trail|valley)/i.test(lower)) {
    return 'outdoor_terrain';
  }
  if (/(council|chamber|office|headquarters|boardroom|oak\s+table|wall\s+map|ministry|desk)/i.test(lower)) {
    return 'office_council';
  }
  if (/(street|cobblestone|streetlamp|alley|sidewalk|archway\s+into\s+the\s+storm|avenue|plaza)/i.test(lower)) {
    return 'street_exterior';
  }
  if (/(dorm|university|workbench|chalkboard)/i.test(lower)) {
    return 'university_dorm_lab';
  }
  if (/(imagined|dreamed|memory|nightmare|mind|vision)/i.test(lower)) {
    return 'mind_space';
  }
  return currentSetId;
}

function detectStateForSet(
  setId: string,
  beat: string,
  timeOfDay: 'day' | 'dusk' | 'night' | 'timeless',
  hasAftermathSmoke: boolean
): string {
  const lower = beat.toLowerCase();
  if (setId === 'doc_2d_stage') {
    if (/(breaking\s+news|bulletin|wire|broadcast)/i.test(lower)) return 'bulletin_dark';
    return 'dossier_light';
  }
  if (setId === 'street_exterior') {
    if (/(rain|storm|midnight|night|dark|flickering)/i.test(lower) || timeOfDay === 'night') {
      return 'midnight_rain';
    }
    if (/(dusk|sunset|evening)/i.test(lower) || timeOfDay === 'dusk') return 'dusk_amber';
    return 'day_clear';
  }
  if (setId === 'office_council') {
    if (hasAftermathSmoke || /(smoke|soot|burst|scar|aftermath)/i.test(lower)) return 'aftermath_smoke';
    if (timeOfDay === 'night') return 'council_night';
    return 'council_day';
  }
  if (setId === 'outdoor_terrain') {
    if (/(storm|dark|night|lantern|midnight|windy)/i.test(lower) || timeOfDay === 'night') {
      return 'storm_night';
    }
    if (/(dusk|sunset)/i.test(lower) || timeOfDay === 'dusk') return 'dusk_ridge';
    return 'clear_day';
  }
  if (setId === 'mind_space') {
    return timeOfDay === 'night' ? 'obsidian_memory' : 'lavender_dream';
  }
  return Object.keys(STAGE_REGISTRY[setId]?.spec.states ?? { study_day: {} })[0] ?? 'study_day';
}

function selectCameraFramingSlots(
  setId: string,
  neededSlots: SpatialSlotName[],
  preferTight: boolean
): string {
  const reg = STAGE_REGISTRY[setId];
  if (!reg) return 'flat_doc';
  const entries = Object.entries(reg.spec.cameras);
  const matching = entries.filter(([, cam]) => {
    const framed = new Set(cam.framesSlots ?? Object.keys(reg.slots));
    return neededSlots.every((s) => framed.has(s));
  });
  if (matching.length === 0) {
    // Fallback to widest camera (first preset in registry is always wide_*)
    return entries[0][0];
  }
  if (preferTight) {
    // Pick the tightest camera (smallest z distance / fewest framed slots) that still frames all required slots
    matching.sort((a, b) => (a[1].framesSlots?.length ?? 99) - (b[1].framesSlots?.length ?? 99));
    return matching[0][0];
  }
  // Prefer wide or two-shot establishing framing
  matching.sort((a, b) => (b[1].framesSlots?.length ?? 0) - (a[1].framesSlots?.length ?? 0));
  return matching[0][0];
}

function injectAnchorBeforeWord(beat: string, targetWord: string, anchorId: string): string {
  const escaped = targetWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rx = new RegExp(`(?<!\\[\\[a:[a-z0-9_]+\\]\\]\\s*)\\b(${escaped})\\b`, 'i');
  if (rx.test(beat)) {
    return beat.replace(rx, `[[a:${anchorId}]] $1`);
  }
  // Fallback: place before the middle word
  const parts = beat.split(' ');
  const idx = Math.max(1, Math.floor(parts.length / 2));
  parts.splice(idx, 0, `[[a:${anchorId}]]`);
  return parts.join(' ');
}

function defaultPoseForMood(mood: 'calm' | 'urgent' | 'stern' | 'shock' | 'determined' | 'inspect'): PuppetPose {
  switch (mood) {
    case 'urgent':
      return { eyes: 'normal', brows: 'worried', mouth: 'neutral', armL: 'rest', armR: 'raised', lookTarget: 'right' };
    case 'stern':
      return { eyes: 'half_lidded', brows: 'angry', mouth: 'frown', armL: 'cross', armR: 'rest', lookTarget: 'prop' };
    case 'shock':
      return { eyes: 'wide', brows: 'worried', mouth: 'open_gasp', armL: 'raised', armR: 'raised', lookTarget: 'camera' };
    case 'determined':
      return { eyes: 'angry_squint', brows: 'angry', mouth: 'gritted', armL: 'rest', armR: 'raised', lookTarget: 'prop' };
    case 'inspect':
      return { eyes: 'normal', brows: 'raised', mouth: 'neutral', armL: 'rest', armR: 'point', lookTarget: 'prop' };
    case 'calm':
    default:
      return { eyes: 'normal', brows: 'neutral', mouth: 'neutral', armL: 'rest', armR: 'rest', lookTarget: 'camera' };
  }
}

/**
 * Deterministic $0 Clause-Level Script Director:
 * Converts ANY raw narration script into a complete, slot-assigned EpisodeSpec with
 * inline `[[a:anchor_id]]` markers, persistent WorldStateLedger, walk-hop entrances,
 * intro callouts, 2D documents/headlines/signs, concrete mounted Prop25D props, and strict literalChecklists.
 */
function directScriptOffline(opts: DirectScriptOptions): DirectScriptResult {
  const beats = sliceProseIntoVisualBeats(opts.rawScript);
  const characters = extractCharactersFromProse(opts.rawScript);
  const sets = buildAllRegisteredSets();
  const ledger = new WorldStateLedger();

  const cast: Record<string, CharacterRigSpec> = {};
  for (const ch of characters) {
    cast[ch.id] = {
      id: ch.id,
      displayName: ch.displayName,
      variants: {
        [ch.defaultVariant]: buildAutoCharacterVariant(ch.id, ch.defaultVariant),
      },
    };
  }

  // Detect initial time-of-day from prose
  if (/\b(midnight|night|storm|streetlamp|lantern)\b/i.test(opts.rawScript)) {
    ledger.setTimeOfDay('night');
  } else if (/\b(dusk|sunset|twilight)\b/i.test(opts.rawScript)) {
    ledger.setTimeOfDay('dusk');
  } else {
    ledger.setTimeOfDay('day');
  }

  let currentSetId = detectStageForBeat(beats[0] ?? '', 'street_exterior');
  if (currentSetId === 'doc_2d_stage') currentSetId = 'street_exterior';
  ledger.setActiveSet(currentSetId);

  let lastPrimaryCharId = characters[0]?.id ?? 'protagonist';
  const introducedChars = new Set<string>();
  const annotatedBeats: string[] = [];
  const shots: ShotSpec[] = [];
  let currentMusicMood: 'M3' | 'M4' | 'M2' | 'SILENCE' | null = null;
  let councilSmokeOccurred = false;

  for (let idx = 0; idx < beats.length; idx++) {
    const rawBeat = beats[idx];
    const lower = rawBeat.toLowerCase();
    const shotNum = idx + 1;
    const shotId = `S${shotNum}`;
    const startAnchorId = `s${shotNum}_start`;

    // 1. Determine stage & state
    const detectedSet = detectStageForBeat(rawBeat, currentSetId);
    const prevSetId = currentSetId;
    const isDocShot = detectedSet === 'doc_2d_stage';
    const activeSetId = isDocShot ? 'doc_2d_stage' : detectedSet;
    if (!isDocShot) {
      currentSetId = activeSetId;
      ledger.setActiveSet(currentSetId);
    }

    const stateName = detectStateForSet(
      activeSetId,
      rawBeat,
      ledger.getTimeOfDay(),
      activeSetId === 'office_council' && councilSmokeOccurred
    );
    const stageState = sets[activeSetId].states[stateName];

    // 2. Build annotated beat text (always begins with shot start anchor)
    let annotatedBeat = `[[a:${startAnchorId}]] ${rawBeat}`;

    // 3. Handle 2D Document / Breaking News Broadcast Shots
    if (isDocShot) {
      const colonIdx = rawBeat.indexOf(':');
      const headline =
        colonIdx >= 0
          ? rawBeat.slice(colonIdx + 1).replace(/[.!?]+$/, '').trim()
          : rawBeat.replace(/[.!?]+$/, '').trim();
      const isBroadcast = /(breaking\s+news|bulletin|flashed|wire|broadcast)/i.test(lower);
      const hitAnchorId = `s${shotNum}_headline`;
      const firstHeadlineWord = headline.split(/\s+/)[0] ?? 'bulletin';
      annotatedBeat = injectAnchorBeforeWord(annotatedBeat, firstHeadlineWord, hitAnchorId);

      const overlay: OverlaySpec = isBroadcast
        ? {
            kind: 'broadcast_hud',
            channelLabel: 'HARBOR CITY WIRE',
            badgeText: 'BREAKING BULLETIN',
            headline,
            subheadline: 'OFFICIAL COUNCIL EMERGENCY ALERT',
            ticker: `${headline.toUpperCase()}  •  CITYWIDE LOCKDOWN ADVISORY  •  HARBOR COUNCIL DISPATCH`,
            accentHex: '#D63031',
            fullScreenBackdrop: true,
            triggerAnchorId: startAnchorId,
            offsetMs: 0,
          }
        : {
            kind: 'kinetic_doc',
            template: 'generic',
            data: {
              docStyle: 'dossier',
              header: 'OFFICIAL DISPATCH',
              title: headline,
              fields: [
                { label: 'SUBJECT', value: headline, highlightAnchorId: hitAnchorId },
                { label: 'STATUS', value: 'URGENT PRIORITY' },
              ],
              stampText: 'URGENT',
              stampColorHex: '#D63031',
              stampAngleDeg: -7,
              stampAnchorId: hitAnchorId,
              backdropHex: '#1D2430',
            },
          };

      const sfx: SfxEventSpec[] = [
        { id: isBroadcast ? 'alarm_chirp' : 'stamp_thunk', triggerAnchorId: hitAnchorId, offsetMs: 0, gainDb: -11 },
      ];

      shots.push({
        id: shotId,
        archetype: 'T4',
        spokenClause: rawBeat,
        sync: {
          startAnchorId,
          cutRule: 'CUT_LEAD',
          transitionIn: 'hard_cut',
        },
        stage: {
          setId: 'doc_2d_stage',
          state: stateName,
          cameraPreset: 'flat_doc',
        },
        actors: [],
        shotProps: [],
        vfx: [],
        overlay,
        audio: {
          sfx,
          zeroSfxVacuum: false,
        },
        worldStateAfter: ledger.snapshot(shotId),
        literalChecklist: {
          requiredEntities: [isBroadcast ? 'headline_broadcast' : 'dossier_document'],
          requiredProps: [isBroadcast ? 'broadcast_headline_hud' : 'kinetic_document'],
          requiredAction: `Display 2D ${isBroadcast ? 'breaking news bulletin' : 'official document'}: "${headline}"`,
          forbiddenDetails: ['puppet_actors'],
        },
      });
      annotatedBeats.push(annotatedBeat);
      continue;
    }

    // 4. Identify mentioned characters in this beat, sorted by exact order of mention (subject first!)
    const beatCharHits: Array<{ ch: CharacterIdentity; pos: number }> = [];
    for (const ch of characters) {
      let bestPos = Infinity;
      for (const alias of ch.aliases) {
        const m = new RegExp(`\\b${alias}\\b`, 'i').exec(rawBeat);
        if (m && m.index < bestPos) bestPos = m.index;
      }
      if (bestPos < Infinity) {
        beatCharHits.push({ ch, pos: bestPos });
      }
    }
    beatCharHits.sort((a, b) => a.pos - b.pos);
    const beatChars: CharacterIdentity[] = beatCharHits.map((h) => h.ch);

    // Pronoun resolution if no explicit name in beat (except pure establishing shot 1 with no human subject)
    const hasPronoun = /\b(she|her|he|his)\b/i.test(rawBeat);
    const mentionsOpeningEnvOnly =
      idx === 0 && beatChars.length === 0 && !hasPronoun && /(rain|street|cobblestone|midnight|city)/i.test(lower);
    if (beatChars.length === 0 && !mentionsOpeningEnvOnly) {
      const fallbackChar = characters.find((c) => c.id === lastPrimaryCharId) ?? characters[0];
      if (fallbackChar) beatChars.push(fallbackChar);
    }
    if (beatChars.length > 0) {
      lastPrimaryCharId = beatChars[0].id;
    }

    // Room persistence: keep actors currently in the same stage across consecutive shots
    // until they explicitly exit or a deliberate T2 solo close-up frames one character.
    const isDeliberateSoloCloseUp =
      beatChars.length === 1 &&
      (/\b(close[- ]?up|solo|alone|face|scar|expression|stared|eyes)\b/i.test(lower) ||
        (/\b(slammed|placed|set|laid)\b/i.test(lower) && /(table|desk|crate)/i.test(lower)));
    const isExplicitExitBeat = /\b(left|exited|departed|walked\s+out|marched\s+out|vanished|fled)\b/i.test(lower);

    if (idx > 0 && activeSetId === prevSetId && !isDeliberateSoloCloseUp && !mentionsOpeningEnvOnly) {
      const stillInRoomIds = ledger.getPresentActors(activeSetId);
      for (const pid of stillInRoomIds) {
        if (!beatChars.some((c) => c.id === pid) && beatChars.length < 3) {
          const chObj = characters.find((c) => c.id === pid);
          if (chObj) beatChars.push(chObj);
        }
      }
    }

    // Update room presence in WorldStateLedger for every actor standing in this stage
    for (const ch of beatChars) {
      ledger.enterActorInSet(ch.id, activeSetId);
    }

    // 5. Extract concrete spoken props (reusing existing ledger compound propId for bare noun references like "lantern" -> "storm_lantern")
    const knownActiveProps = ledger.getActiveProps();
    const propMentions = extractPropsFromBeat(rawBeat).map((pm) => {
      if (pm.isBuiltInMap) return pm;
      const existingCompound = knownActiveProps.find(
        (kp) => kp !== pm.propId && kp.endsWith(`_${pm.propId}`)
      );
      return existingCompound ? { ...pm, propId: existingCompound } : pm;
    });

    // 6. Detect persistent World-State injury / blast / soot event
    const triggersInjuryBlast =
      /(burst|detonat|explod|scar|burn|wound)/i.test(lower) &&
      (/(scar|soot|coat|cheek|face|blast|canister)/i.test(lower));
    const isWalkBeat = /\b(hurried|walked|stepped|entered|strode|ran|marched)\b/i.test(lower);
    const isDropRollBeat = /\b(hissed|rolled|dropped|tossed|skidded)\b/i.test(lower) && propMentions.length > 0;
    const isHandoverBeat = /\b(handed|gave|passed)\b/i.test(lower) && beatChars.length >= 2 && propMentions.length > 0;
    const isSlamDeskBeat = /\b(slammed|placed|set|laid)\b/i.test(lower) && /(table|desk|crate)/i.test(lower);
    const isRaiseBeat = /\b(raised|lifted|held\s+up)\b/i.test(lower);
    const isPointBeat = /\b(pointed|gestured)\b/i.test(lower);
    const isUnlockBeat = /\b(unlocked|opened|froze)\b/i.test(lower);
    const isWipingSoot = /\b(wiping\s+soot|soot)\b/i.test(lower);

    // Build actors with named Spatial Slots & persistent ledger variants
    const actors: ShotActorSpec[] = [];
    const neededSlots: SpatialSlotName[] = [];
    const shotProps: ShotPropSpec[] = [];
    const vfx: VfxEventSpec[] = [];
    const sfx: SfxEventSpec[] = [];
    let overlay: OverlaySpec | undefined;

    const actorSlotForIndex = (i: number, total: number): SpatialSlotName => {
      if (total === 1) return 'actor_center';
      if (total === 2) return i === 0 ? 'actor_left' : 'actor_right';
      return i === 0 ? 'actor_left' : i === 1 ? 'actor_center' : 'actor_right';
    };

    for (let ci = 0; ci < beatChars.length; ci++) {
      const ch = beatChars[ci];
      ledger.ensureCharacter(ch.id, ch.defaultVariant, activeSetId);
      const currentVar = ledger.getCharacterVariant(ch.id, ch.defaultVariant);
      const slot = actorSlotForIndex(ci, beatChars.length);
      neededSlots.push(slot);

      let initialPose = defaultPoseForMood(
        triggersInjuryBlast
          ? 'shock'
          : isSlamDeskBeat || isWipingSoot
            ? 'stern'
            : isWalkBeat
              ? 'urgent'
              : isPointBeat
                ? 'inspect'
                : isUnlockBeat
                  ? 'determined'
                  : 'calm'
      );

      if (isRaiseBeat && ci === 0) {
        initialPose = { ...initialPose, armR: 'raised', lookTarget: 'prop' };
      }

      const actorSpec: ShotActorSpec = {
        characterId: ch.id,
        variant: currentVar,
        slot,
        facing: beatChars.length === 2 ? (ci === 0 ? 'right' : 'left') : isWalkBeat ? 'right' : 'front',
        initialPose,
        initialCarryProp: 'none',
        actions: [],
      };

      // Walk-hop entrance using named spatial slots!
      if (isWalkBeat && ci === 0) {
        const fromSlot: SpatialSlotName =
          /(doorway|archway|into|through)/i.test(lower) ? 'doorway' : 'actor_left';
        const toSlot: SpatialSlotName = slot;
        neededSlots.push(fromSlot);
        actorSpec.walkOnEntry = {
          fromSlot,
          toSlot,
          durationMs: 1350,
        };
        sfx.push({ id: 'cloth_whoosh', triggerAnchorId: startAnchorId, offsetMs: 120, gainDb: -16 });
      }

      // First appearance -> T3 <IntroCallout /> locked to exact character name anchor!
      if (!introducedChars.has(ch.id) && !overlay && beatChars.length === 1) {
        introducedChars.add(ch.id);
        const nameAnchorId = `s${shotNum}_intro_${ch.id}`;
        const nameToken = ch.aliases.find((a) => new RegExp(`\\b${a}\\b`, 'i').test(rawBeat)) ?? ch.displayName;
        annotatedBeat = injectAnchorBeforeWord(annotatedBeat, nameToken.split(/\s+/)[0], nameAnchorId);
        overlay = {
          kind: 'intro_callout',
          targetActorId: ch.id,
          text: ch.displayName.toLowerCase(),
          side: 'left',
          theme: 'auto',
          triggerAnchorId: nameAnchorId,
          offsetMs: 0,
        };
        sfx.push({ id: 'ui_pop', triggerAnchorId: nameAnchorId, offsetMs: 0, gainDb: -14 });
      } else if (!introducedChars.has(ch.id)) {
        introducedChars.add(ch.id);
      }

      // Mid-shot pointing gesture synced to verb anchor (use point_up for wall/high targets!)
      if (isPointBeat && ci === 0) {
        const ptAnchor = `s${shotNum}_point`;
        annotatedBeat = injectAnchorBeforeWord(annotatedBeat, 'pointed', ptAnchor);
        const isHighTarget = /(wall|map|chalkboard|sky|castle|above|sign|banner|portrait|high|window|ceiling)/i.test(lower);
        actorSpec.actions.push({
          triggerAnchorId: ptAnchor,
          offsetMs: 0,
          patchPose: { armR: isHighTarget ? 'point_up' : 'point', brows: 'raised', lookTarget: 'prop' },
        });
      }

      // Mid-shot freeze / realization beat synced to "froze"
      if (isUnlockBeat && ci === 0) {
        const unlockAnchor = `s${shotNum}_unlock`;
        const frozeAnchor = `s${shotNum}_froze`;
        if (/\bunlocked\b/i.test(rawBeat)) {
          annotatedBeat = injectAnchorBeforeWord(annotatedBeat, 'unlocked', unlockAnchor);
          sfx.push({ id: 'metal_clink', triggerAnchorId: unlockAnchor, offsetMs: 0, gainDb: -11 });
        }
        if (/\bfroze\b/i.test(rawBeat)) {
          annotatedBeat = injectAnchorBeforeWord(annotatedBeat, 'froze', frozeAnchor);
          actorSpec.actions.push({
            triggerAnchorId: frozeAnchor,
            offsetMs: 0,
            patchPose: { eyes: 'wide', brows: 'worried', mouth: 'open_gasp', armL: 'raised', lookTarget: 'prop' },
          });
        }
      }

      // Persistent World-State change (injury + soot swap locked to impact anchor!)
      if (triggersInjuryBlast && ci === 0) {
        const blastAnchor = `s${shotNum}_blast`;
        const triggerWord = /\bburst\b/i.test(rawBeat) ? 'burst' : /\bscar\b/i.test(rawBeat) ? 'scar' : 'detonated';
        annotatedBeat = injectAnchorBeforeWord(annotatedBeat, triggerWord, blastAnchor);

        const nextVar = 'scarred_soot';
        if (!cast[ch.id].variants[nextVar]) {
          cast[ch.id].variants[nextVar] = buildAutoCharacterVariant(
            ch.id,
            nextVar,
            cast[ch.id].variants[ch.defaultVariant]
          );
        }
        actorSpec.actions.push({
          triggerAnchorId: blastAnchor,
          offsetMs: 34,
          swapVariant: nextVar,
          patchPose: {
            eyes: 'wide',
            brows: 'worried',
            mouth: 'open_gasp',
            armL: 'raised',
            armR: 'raised',
            headTiltDeg: -6,
          },
        });

        vfx.push(
          {
            id: `${shotId}_flash`,
            preset: 'flash_1f',
            triggerAnchorId: blastAnchor,
            offsetMs: 0,
            durationMs: 34,
            colorHex: '#FFFFFF',
            slot: 'actor_center',
            scale: 1,
          },
          {
            id: `${shotId}_smoke`,
            preset: 'smoke_dust_burst',
            triggerAnchorId: blastAnchor,
            offsetMs: 34,
            durationMs: 1100,
            slot: 'actor_center',
            scale: 1.25,
          }
        );
        sfx.push({ id: 'emerald_blast', triggerAnchorId: blastAnchor, offsetMs: 0, gainDb: -9 });
        ledger.applyCharacterInjury(ch.id, nextVar, 'cheek_scar_and_soot');
        if (activeSetId === 'office_council') councilSmokeOccurred = true;
      }

      actors.push(actorSpec);
    }

    // Ensure explosion / fire / smoke / hellfire beats ALWAYS spawn a visible billowing smoke-burst VFX cloud
    const isSmokeFireBeat = /(explod|detonat|blast|hellfire|fire|flame|smoke|canister|blew\s+the)/i.test(lower);
    if (isSmokeFireBeat && !vfx.some((v) => v.preset === 'smoke_dust_burst')) {
      const smokeWord =
        rawBeat.match(/\b(hellfire|fire|flame|smoke|exploded|detonated|blast|canister|blew)\b/i)?.[1] ?? 'smoke';
      const smokeAnchor = `s${shotNum}_smoke_vfx`;
      annotatedBeat = injectAnchorBeforeWord(annotatedBeat, smokeWord, smokeAnchor);
      const isFiery = /(hellfire|fire|flame|explod|detonat|blew)/i.test(lower);
      vfx.push({
        id: `${shotId}_smoke_burst`,
        preset: 'smoke_dust_burst',
        triggerAnchorId: smokeAnchor,
        offsetMs: 0,
        durationMs: 1200,
        colorHex: isFiery ? '#FF6B35' : '#D5DCE2',
        slot: actors.length > 0 ? (actors[0].slot ?? 'actor_center') : 'floor_front',
        scale: 1.3,
      });
    }

    // If an actor explicitly exited on this beat, remove them from the room's presentActors for the next shot
    if (isExplicitExitBeat && beatChars[0]) {
      ledger.exitActorFromSet(beatChars[0].id, activeSetId);
    }

    // 7. Mount concrete spoken props into named Spatial Slots with anchor-triggered behaviors!
    const requiredProps: string[] = [];

    // Opening street/location DiegeticSign if a street name is spoken on shot 1
    const streetMatch = rawBeat.match(/\b([A-Z][a-z]+\s+(?:Street|Avenue|Road|Square|Alley))\b/);
    if (streetMatch && !overlay) {
      const signTitle = streetMatch[1];
      overlay = {
        kind: 'diegetic_sign',
        style: 'street_sign',
        title: signTitle,
        subtitle: ledger.getTimeOfDay() === 'night' ? 'MIDNIGHT' : undefined,
        position: 'top_left',
        triggerAnchorId: startAnchorId,
        offsetMs: 0,
      };
      requiredProps.push(`diegetic_sign_${toSnakeId(signTitle)}`);
    }

    if (overlay?.kind === 'intro_callout') {
      requiredProps.push(`callout_${toSnakeId(overlay.text)}`);
    }

    for (const pm of propMentions) {
      if (pm.isBuiltInMap) {
        requiredProps.push(pm.propId);
        neededSlots.push('wall_focus');
        continue;
      }

      const propAnchor = `s${shotNum}_prop_${pm.propId}`;
      annotatedBeat = injectAnchorBeforeWord(annotatedBeat, pm.matchedWord, propAnchor);
      ledger.registerActiveProp(pm.propId);
      requiredProps.push(pm.propId);

      if (isDropRollBeat) {
        neededSlots.push('doorway', 'floor_front');
        shotProps.push({
          id: `${shotId}_${pm.propId}`,
          propId: pm.propId,
          slot: 'doorway',
          scale: 0.95,
          initiallyVisible: true,
          behaviors: [
            {
              type: 'drop_and_roll',
              triggerAnchorId: propAnchor,
              offsetMs: 0,
              durationMs: 780,
              targetSlot: 'floor_front',
            },
          ],
        });
        sfx.push({ id: 'hiss_canister', triggerAnchorId: propAnchor, offsetMs: 0, gainDb: -10 });
      } else if (isSlamDeskBeat) {
        neededSlots.push('desk_surface');
        shotProps.push({
          id: `${shotId}_${pm.propId}`,
          propId: pm.propId,
          slot: 'desk_surface',
          scale: 1.0,
          initiallyVisible: false,
          behaviors: [
            { type: 'appear', triggerAnchorId: propAnchor, offsetMs: 0, durationMs: 180 },
            { type: 'glint', triggerAnchorId: propAnchor, offsetMs: 180, durationMs: 360 },
          ],
        });
        sfx.push({ id: 'stamp_thunk', triggerAnchorId: propAnchor, offsetMs: 0, gainDb: -10 });
      } else if (isHandoverBeat && actors.length >= 2) {
        neededSlots.push('hand_prop_R');
        const giver = actors[0].characterId;
        const receiver = actors[1].characterId;
        ledger.grantPropToCharacter(receiver, pm.propId);
        shotProps.push({
          id: `${shotId}_${pm.propId}`,
          propId: pm.propId,
          slot: 'hand_prop_R',
          attachActorId: giver,
          scale: 0.9,
          initiallyVisible: true,
          behaviors: [
            {
              type: 'move_to_slot',
              triggerAnchorId: propAnchor,
              offsetMs: 0,
              durationMs: 520,
              targetSlot: 'hand_prop_R',
              targetActorId: receiver,
            },
            { type: 'glint', triggerAnchorId: propAnchor, offsetMs: 260, durationMs: 340 },
          ],
        });
        sfx.push({ id: 'metal_clink', triggerAnchorId: propAnchor, offsetMs: 0, gainDb: -12 });
      } else if (/(mud|buried|ground|floor|chest|lid|rocks)/i.test(lower) && !/(lantern|lamp)/i.test(pm.propId)) {
        neededSlots.push('floor_front');
        shotProps.push({
          id: `${shotId}_${pm.propId}`,
          propId: pm.propId,
          slot: 'floor_front',
          scale: 1.05,
          initiallyVisible: true,
          behaviors: [{ type: 'glint', triggerAnchorId: propAnchor, offsetMs: 0, durationMs: 420 }],
        });
      } else if (actors.length > 0) {
        neededSlots.push('hand_prop_R');
        ledger.grantPropToCharacter(actors[0].characterId, pm.propId);
        shotProps.push({
          id: `${shotId}_${pm.propId}`,
          propId: pm.propId,
          slot: 'hand_prop_R',
          attachActorId: actors[0].characterId,
          scale: 0.92,
          initiallyVisible: true,
          emissiveHex: /(lantern|lamp|torch)/i.test(pm.propId) ? '#FFD68A' : undefined,
          behaviors: [{ type: 'glint', triggerAnchorId: propAnchor, offsetMs: 0, durationMs: 380 }],
        });
      } else {
        neededSlots.push('desk_surface');
        shotProps.push({
          id: `${shotId}_${pm.propId}`,
          propId: pm.propId,
          slot: 'desk_surface',
          scale: 1.0,
          initiallyVisible: true,
          behaviors: [{ type: 'glint', triggerAnchorId: propAnchor, offsetMs: 0, durationMs: 380 }],
        });
      }
    }

    // Continuity: if a later beat references "the lid" / "unlocked" on outdoor_terrain where iron_chest was discovered, keep iron_chest + silver_key visible!
    if (isUnlockBeat && ledger.getActiveProps().includes('iron_chest')) {
      if (!shotProps.some((p) => p.propId === 'iron_chest')) {
        neededSlots.push('floor_front');
        shotProps.push({
          id: `${shotId}_iron_chest`,
          propId: 'iron_chest',
          slot: 'floor_front',
          scale: 1.05,
          initiallyVisible: true,
          emissiveHex: '#FFD68A',
          behaviors: [{ type: 'glint', triggerAnchorId: startAnchorId, offsetMs: 180, durationMs: 450 }],
        });
        requiredProps.push('iron_chest');
      }
      if (
        actors[0] &&
        ledger.getCharacterCarriedProps(actors[0].characterId).includes('silver_key') &&
        !shotProps.some((p) => p.propId === 'silver_key')
      ) {
        neededSlots.push('hand_prop_R');
        shotProps.push({
          id: `${shotId}_silver_key`,
          propId: 'silver_key',
          slot: 'hand_prop_R',
          attachActorId: actors[0].characterId,
          scale: 0.85,
          initiallyVisible: true,
          behaviors: [{ type: 'glint', triggerAnchorId: startAnchorId, offsetMs: 80, durationMs: 340 }],
        });
        requiredProps.push('silver_key');
      }
    }

    // Continuity: if "lantern beam" is mentioned without re-extracting storm_lantern, keep Mara's storm_lantern in hand!
    if (
      /\blantern\b/i.test(lower) &&
      actors[0] &&
      !shotProps.some((p) => /lantern/.test(p.propId)) &&
      ledger.getCharacterCarriedProps(actors[0].characterId).includes('storm_lantern')
    ) {
      neededSlots.push('hand_prop_R');
      shotProps.push({
        id: `${shotId}_storm_lantern`,
        propId: 'storm_lantern',
        slot: 'hand_prop_R',
        attachActorId: actors[0].characterId,
        scale: 0.92,
        initiallyVisible: true,
        emissiveHex: '#FFD68A',
        behaviors: [],
      });
      if (!requiredProps.includes('storm_lantern')) requiredProps.push('storm_lantern');
    }

    // Add built-in stage props mentioned explicitly in the spoken clause
    const stageDef = STAGE_REGISTRY[activeSetId];
    if (stageDef) {
      for (const builtIn of [...stageDef.baseProps, ...Object.values(stageDef.groupProps).flat()]) {
        const wordStem = builtIn.replace(/_/g, ' ').split(' ').pop() ?? '';
        if (wordStem.length >= 4 && new RegExp(`\\b${wordStem}`, 'i').test(lower) && !requiredProps.includes(builtIn)) {
          requiredProps.push(builtIn);
        }
      }
    }

    // Ensure at least 1 concrete prop or environment anchor is tracked in requiredProps
    if (requiredProps.length === 0 && stageDef?.baseProps[0]) {
      requiredProps.push(stageDef.baseProps[0]);
    }

    // 8. Select guaranteed-framing camera preset & deterministic camera motion
    const preferTight =
      actors.length === 1 && !isWalkBeat && !isDropRollBeat && (isUnlockBeat || isRaiseBeat || overlay?.kind === 'intro_callout');
    const cameraPreset = selectCameraFramingSlots(activeSetId, [...new Set(neededSlots)], preferTight);

    const isLastShot = idx === beats.length - 1;
    const cameraMotion: ShotSpec['stage']['cameraMotion'] = triggersInjuryBlast
      ? {
          type: 'shake',
          amount: 0.06,
          easing: 'dampedShake',
          shakeTriggerAnchorId: `s${shotNum}_blast`,
          shakeDurationMs: 500,
          shakeIntensity: 0.24,
          punchScale: 1.12,
        }
      : isLastShot
        ? {
            type: 'pull_out',
            amount: 0.08,
            easing: 'easeOutQuad',
            shakeDurationMs: 460,
            shakeIntensity: 0.2,
            punchScale: 1.12,
          }
        : idx === 0
          ? {
              type: 'dolly',
              amount: 0.05,
              dollyDelta: [0.35, 0.01, -0.35],
              easing: 'linear',
              shakeDurationMs: 460,
              shakeIntensity: 0.2,
              punchScale: 1.12,
            }
          : {
              type: 'push_in',
              amount: 0.06,
              easing: 'easeOutQuad',
              shakeDurationMs: 460,
              shakeIntensity: 0.2,
              punchScale: 1.12,
            };

    // 9. Select music cue transitions cleanly across narrative acts
    let musicCue: NonNullable<ShotSpec['audio']>['musicCue'];
    const targetMood: 'M3' | 'M4' | 'M2' =
      isLastShot
        ? 'M2'
        : triggersInjuryBlast || councilSmokeOccurred || activeSetId === 'outdoor_terrain'
          ? 'M4'
          : 'M3';
    if (currentMusicMood === null) {
      musicCue = {
        mood: targetMood,
        trackId: targetMood === 'M3' ? 'm3_noir_chamber' : 'm4_brooding_tension',
        transition: 'start',
        fadeMs: 140,
        gainDb: -19,
      };
      currentMusicMood = targetMood;
    } else if (targetMood !== currentMusicMood) {
      musicCue = {
        mood: targetMood,
        trackId: targetMood === 'M2' ? 'm2_solo_piano_coda' : 'm4_brooding_tension',
        transition: 'crossfade',
        fadeMs: 320,
        gainDb: targetMood === 'M2' ? -21 : -18,
      };
      currentMusicMood = targetMood;
    }

    // 10. Strict literalChecklist + forbiddenDetails
    const requiredEntities =
      actors.length > 0
        ? actors.map((a) => (isPersistentStateVariant(a.variant) ? `${a.characterId}_${a.variant}` : a.characterId))
        : [`stage_${activeSetId}`];

    const forbiddenDetails: string[] = [];
    if (overlay?.kind === 'intro_callout') {
      forbiddenDetails.push(stageState.backdropLuminance === 'dark' ? 'black_callout_ink' : 'white_callout_ink');
    }
    for (const a of actors) {
      if (isPersistentStateVariant(a.variant)) {
        forbiddenDetails.push(`unscarred_${a.characterId}`);
      }
    }
    if (forbiddenDetails.length === 0) {
      forbiddenDetails.push('unrelated_filler_props');
    }

    const locationChanged = idx > 0 && activeSetId !== prevSetId;
    const cutRule: ShotSpec['sync']['cutRule'] =
      idx === 0 ? 'EXACT' : locationChanged ? 'CUT_PRELAP' : 'CUT_STD';

    shots.push({
      id: shotId,
      archetype: overlay?.kind === 'intro_callout' ? 'T3' : triggersInjuryBlast ? 'T6' : isSlamDeskBeat ? 'T2' : 'T1',
      spokenClause: rawBeat,
      sync: {
        startAnchorId,
        cutRule,
        transitionIn: 'hard_cut',
      },
      stage: {
        setId: activeSetId,
        state: stateName,
        cameraPreset,
        cameraMotion,
      },
      actors,
      shotProps,
      vfx,
      overlay,
      audio: {
        musicCue,
        sfx,
        zeroSfxVacuum: isLastShot,
        zeroSfxTailSec: isLastShot ? 1.5 : undefined,
      },
      worldStateAfter: ledger.snapshot(shotId),
      literalChecklist: {
        requiredEntities,
        requiredProps,
        requiredAction: rawBeat,
        forbiddenDetails,
      },
    });

    annotatedBeats.push(annotatedBeat);
  }

  const annotatedScript = annotatedBeats.join(' ');
  // Self-verify anchor parser cleanliness
  parseAnnotatedScript(annotatedScript);

  // Dynamically derive scenario-matched Lyria 3 musicCues[] from all non-silence music cues emitted across shots
  const musicCueDefs: EpisodeMusicCueDef[] = [];
  const seenMusicTracks = new Set<string>();
  const defaultScenarioPromptForTrack = (trackId: string, mood: string, setId: string): string => {
    if (mood === 'M2') {
      return 'Sparse, melancholic solo felt piano and hushed low strings coda in D minor, intimate reflective documentary ending underscore, slow tempo 72 BPM.';
    }
    if (mood === 'M4' || mood === 'M5') {
      return `Brooding cinematic suspense underscore for ${setId.replace(/_/g, ' ')}, deep bowed cello drone, subtle pulsing low percussion and tense minor strings, 108 BPM.`;
    }
    if (mood === 'M6' || mood === 'M7') {
      return 'Monumental regal orchestral brass, low organ pedal and stately strings in D minor, commanding imperial theme, 86 BPM.';
    }
    if (mood === 'M1') {
      return 'Ethereal pastel dreamscape celesta, delicate harp arpeggios and shimmering warm string harmonics, weightless floating mood, 84 BPM.';
    }
    return `Focused modern documentary chamber underscore for ${setId.replace(/_/g, ' ')} (${trackId.replace(/_/g, ' ')}), crisp pizzicato strings, warm felt piano and subtle woodwind pulse, 102 BPM.`;
  };

  for (const s of shots) {
    const mc = s.audio?.musicCue;
    if (!mc || mc.mood === 'SILENCE' || seenMusicTracks.has(mc.trackId)) continue;
    seenMusicTracks.add(mc.trackId);
    musicCueDefs.push({
      trackId: mc.trackId,
      mood: mc.mood,
      scenarioPrompt: defaultScenarioPromptForTrack(mc.trackId, mc.mood, s.stage.setId),
      model: 'lyria-3-clip-preview',
      loopCrossfadeMs: 1200,
    });
  }

  const episode: EpisodeSpec = EpisodeSpecSchema.parse({
    id: opts.episodeId ?? 'auto-directed',
    title: opts.title ?? 'Auto-Directed Narrative',
    fps: DEFAULT_FPS,
    resolution: { width: 1920, height: 1080 },
    voice: {
      provider: 'elevenlabs',
      voiceId: 'local_narrator_baritone',
      modelId: 'eleven_multilingual_v2',
      speed: 1.05,
      stability: 0.6,
      style: 0.15,
    },
    props: {},
    cast,
    sets,
    musicCues: musicCueDefs,
    worldStateLedger: ledger.getHistory(),
    chapters: [
      {
        id: 'ch1_auto',
        title: opts.title ?? 'Auto-Directed Chapter',
        annotatedScript,
        endHoldSec: 1.0,
        shots,
      },
    ],
  });

  const totalWords = countWords(opts.rawScript);
  return {
    episode,
    directorMode: 'offline_deterministic',
    beatCount: shots.length,
    avgWordsPerBeat: Number((totalWords / Math.max(1, shots.length)).toFixed(2)),
  };
}

/**
 * Live Gemini Flash Script Director using native `fetch` against the Gemini REST API.
 * Feeds the Stage Registry manifest + narration-visual-sync.md 6 laws + raw prose and
 * validates the returned EpisodeSpec against Zod before returning.
 */
async function directScriptWithGemini(
  opts: DirectScriptOptions,
  apiKey: string,
  model: string
): Promise<DirectScriptResult | null> {
  const manifest = buildDirectorStageManifest();
  const syncLawsPath = path.join(opts.rootDir, 'analysis', 'narration-visual-sync.md');
  const syncLawsSummary = fs.existsSync(syncLawsPath)
    ? fs.readFileSync(syncLawsPath, 'utf8').slice(0, 4500)
    : 'Cut 6-12 word beats, pre-cut -1 to -2f, lock intra-shot actions 0f, maintain strict literal accuracy.';

  const systemPrompt = [
    'You are a deterministic Narration-to-Scene Director for a 30 fps 3D/2.5D documentary cartoon engine.',
    'Convert the raw narration prose into a JSON object matching EpisodeSpec with:',
    '- 6-12 word visual beats (~6.5-10 words/shot), inline [[a:anchor_id]] markers on exact shot starts and trigger nouns/verbs.',
    '- Strictly use ONLY stage setIds, state names, cameraPresets, and named Spatial Slots from the manifest.',
    '- NEVER guess raw [x,y,z] coordinates; always assign actors & shotProps to named slots.',
    '- Maintain persistent World-State continuity across consecutive shots (injuries/soot/carried props AND presentActors[] in the same room persist until explicit exit or deliberate T2 solo close-up).',
    '- Use armR/armL="point_up" when pointing at wall/high targets (maps, chalkboards, banners, sky), and spawn visible smoke_dust_burst VFX on explosion/fire/smoke beats.',
    '- Route readable headlines/signs/documents to BroadcastHUD, DiegeticSign, or generic KineticDocument overlays.',
    '- Dynamically emit `episode.musicCues[]` (array of { trackId, mood, scenarioPrompt, model: "lyria-3-clip-preview", loopCrossfadeMs: 1200 }) matching every distinct narrative/location/tonal pivot in the script, and reference those exact trackIds from shot.audio.musicCue.',
    '- Provide a strict literalChecklist on every shot where every requiredProp is mounted in shotProps, a visible stage group, or an overlay.',
    `REGISTERED STAGE MANIFEST:\n${JSON.stringify(manifest)}`,
    `SYNCHRONIZATION LAWS:\n${syncLawsSummary}`,
  ].join('\n\n');

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Direct this raw narration script into a complete valid EpisodeSpec JSON (episodeId="${opts.episodeId ?? 'auto-directed'}", title="${opts.title ?? 'Auto-Directed Narrative'}"):\n\n${opts.rawScript}`,
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!res.ok) return null;
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawJsonText = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawJsonText) return null;

    const parsedRaw = JSON.parse(rawJsonText) as Partial<EpisodeSpec>;
    parsedRaw.sets = { ...buildAllRegisteredSets(), ...(parsedRaw.sets ?? {}) };
    const validated = EpisodeSpecSchema.parse(parsedRaw);
    parseAnnotatedScript(validated.chapters[0].annotatedScript);

    const shotCount = validated.chapters[0].shots.length;
    return {
      episode: validated,
      directorMode: 'gemini_live',
      beatCount: shotCount,
      avgWordsPerBeat: Number((countWords(opts.rawScript) / Math.max(1, shotCount)).toFixed(2)),
    };
  } catch {
    return null;
  }
}

/**
 * Main Clause-Level Script Director entry point.
 * Automatically uses live Gemini Flash when `GEMINI_API_KEY` is configured (unless `offline: true`),
 * and cleanly runs the deterministic `$0` offline director when no key is set or on fallback.
 */
export async function directFromRawScript(opts: DirectScriptOptions): Promise<DirectScriptResult> {
  const dotEnv = loadDotEnv(opts.rootDir);
  const apiKey = opts.offline
    ? ''
    : opts.geminiApiKey || process.env.GEMINI_API_KEY || dotEnv.GEMINI_API_KEY || '';
  const model =
    opts.geminiModel || process.env.GEMINI_MODEL || dotEnv.GEMINI_MODEL || 'gemini-2.5-flash';

  if (apiKey) {
    const liveResult = await directScriptWithGemini(opts, apiKey, model);
    if (liveResult) return liveResult;
    console.warn('[scriptDirector] Live Gemini call unavailable or schema-invalid; falling back to $0 offline director.');
  }

  return directScriptOffline(opts);
}
