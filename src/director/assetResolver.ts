import fs from 'node:fs';
import path from 'node:path';
import type {
  CharacterRigSpec,
  CharacterVariantSpec,
  EpisodeSpec,
  PropAssetSpec,
} from '../schema/episode';
import { getVisibleStageBuiltInProps } from '../remotion/sets/stageRegistry';
import { renderProgrammaticPropPng } from './propFallbackRenderer';

export interface AssetResolverOptions {
  rootDir: string;
  offline?: boolean;
  geminiApiKey?: string;
  geminiImageModel?: string;
  forceRegenerateProps?: string[];
  clarityBoostProps?: string[];
}

export interface AssetResolutionReport {
  routed2DTemplates: string[];
  generatedCharacters: string[];
  generatedVariants: string[];
  resolvedProps: Array<{
    propId: string;
    mode: 'existing' | 'gemini_image' | 'programmatic_fallback';
    assetPath: string;
    publicPath: string;
  }>;
}

const TEXT_OR_DOC_PROP_REGEX =
  /(headline|bulletin|news|broadcast|sign|plaque|dossier|warrant|passport|diploma|parchment|callout_|certificate|newspaper|marquee|machine_notes|red_circles|expelled_stamp)/i;
const VFX_OR_ENV_PROP_REGEX =
  /(starburst|smoke_burst|explosion|flash|drifting_ash|rain|storm_rain|snow|godray|lightning|emerald_flare|packed_box|ash|sparks|memory_rings)/i;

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

function hashId(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Deterministically creates a distinct JSON <PuppetRig3D /> variant for any newly named
 * character or injury/costume state so zero hand-written cast definitions are required.
 */
export function buildAutoCharacterVariant(
  characterId: string,
  variantName: string,
  baseVariant?: CharacterVariantSpec
): CharacterVariantSpec {
  const h = hashId(characterId);
  const palettes: Array<CharacterVariantSpec['palette']> = [
    {
      skin: '#F1BE98',
      hair: '#2A2220',
      primary: '#3C546E', // Inspector navy trench/jacket
      secondary: '#D9CFC0',
      trousers: '#2D3440',
      shoes: '#1D2128',
      accent: '#C9423A',
    },
    {
      skin: '#EBB48E',
      hair: '#58504A',
      primary: '#5C4438', // Councilor tweed/suit
      secondary: '#E6DEC8',
      trousers: '#3A3533',
      shoes: '#241E1B',
      accent: '#8C2D36',
    },
    {
      skin: '#D69B74',
      hair: '#201B19',
      primary: '#496352',
      secondary: '#DCE3DE',
      trousers: '#313C3B',
      shoes: '#202426',
      accent: '#D4A03D',
    },
    {
      skin: '#F4C4A0',
      hair: '#7A4C2E',
      primary: '#6A4C66',
      secondary: '#EDE6EC',
      trousers: '#3B3442',
      shoes: '#252029',
      accent: '#3F7EA6',
    },
  ];

  const isScarred = /(scar|wound|cut|slash|burn|singed)/i.test(variantName);
  const isSevereScar = /(severe|deep|singed)/i.test(variantName);
  const isSoot = /(soot|ash|smoke|mud|dirt|singed|storm)/i.test(variantName);
  const isFormal = /(councilor|dean|mayor|official|formal|suit|executive|thorne)/i.test(
    `${characterId}_${variantName}`
  );

  const pal = baseVariant
    ? { ...baseVariant.palette }
    : { ...palettes[h % palettes.length] };

  return {
    scale: baseVariant?.scale ?? 1.0,
    palette: pal,
    outfitStyle: baseVariant?.outfitStyle ?? (isFormal ? 'dress_shirt_tie' : 'open_jacket'),
    hairStyle: isSoot
      ? 'singed_tousled'
      : baseVariant?.hairStyle ?? (h % 2 === 0 ? 'victor_swept' : 'reed_parted'),
    scarOverlay: isSevereScar ? 'severe' : isScarred ? 'thin' : baseVariant?.scarOverlay ?? 'none',
    sootOverlay: isSoot || Boolean(baseVariant?.sootOverlay),
  };
}

function estimatePropDimensions(propId: string): { widthMeters: number; heightMeters: number } {
  const id = propId.toLowerCase();
  if (/throne/.test(id)) return { widthMeters: 1.75, heightMeters: 2.15 };
  if (/robot|doombot|army|armies/.test(id)) return { widthMeters: 1.65, heightMeters: 1.45 };
  if (/castle|fortress|citadel/.test(id)) return { widthMeters: 1.85, heightMeters: 1.65 };
  if (/tent|campfire|camp/.test(id)) return { widthMeters: 1.65, heightMeters: 1.35 };
  if (/banner|crown|doomstadt/.test(id)) return { widthMeters: 1.15, heightMeters: 1.45 };
  if (/demon|sigil|pentagram/.test(id)) return { widthMeters: 1.45, heightMeters: 1.45 };
  if (/medicine/.test(id)) return { widthMeters: 0.68, heightMeters: 0.56 };
  if (/chest|crate|trunk|vault|briefcase/.test(id)) return { widthMeters: 0.96, heightMeters: 0.82 };
  if (/ledger|book|dossier|map|scroll/.test(id)) return { widthMeters: 0.72, heightMeters: 0.78 };
  if (/lantern|lamp|torch/.test(id)) return { widthMeters: 0.68, heightMeters: 0.78 };
  if (/canister|vial|flask|bottle/.test(id)) return { widthMeters: 0.56, heightMeters: 0.64 };
  if (/key|compass|badge|monocle|ring/.test(id)) return { widthMeters: 0.58, heightMeters: 0.58 };
  return { widthMeters: 0.72, heightMeters: 0.72 };
}

/**
 * Optional live Gemini Image Generation REST API call via native `fetch` (zero npm dependencies).
 * Saves raw PNG returned by Gemini when available; returns false if unavailable so caller falls back cleanly.
 */
async function tryGenerateGeminiPropPng(
  propId: string,
  apiKey: string,
  model: string,
  outputPaths: string[]
): Promise<boolean> {
  const humanLabel = propId.replace(/_/g, ' ');
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const prompt = [
    `Single isolated flat-shaded 2D cartoon prop icon of: ${humanLabel}.`,
    'Clean bold dark ink outline, stylized documentary-cartoon illustration, centered with generous padding.',
    'Pure transparent or flat solid background, NO text labels, NO watermarks, NO floor shadow, NO extra objects.',
  ].join(' ');

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseModalities: ['IMAGE'],
        },
      }),
    });

    if (!res.ok) return false;
    const json = (await res.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{
            inlineData?: { mimeType?: string; data?: string };
          }>;
        };
      }>;
    };

    const imgPart = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
    if (!imgPart?.inlineData?.data) return false;
    const buf = Buffer.from(imgPart.inlineData.data, 'base64');
    if (buf.length < 256) return false;

    for (const outPath of outputPaths) {
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, buf);
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Pre-compilation On-Demand Literal Asset Resolver:
 * 1. Routes readable headlines/signs/documents to code-native 2D templates (zero AI text gibberish).
 * 2. Auto-generates JSON <PuppetRig3D /> character rigs & injury/outfit variants for any newly named entity.
 * 3. Resolves every concrete missing prop into `assets/props/<prop_id>.png` (+ `public/assets/props/<prop_id>.png`)
 *    via Gemini Image Gen (when live key is configured) or clean programmatic SDF RGBA PNG fallback ($0 offline),
 *    and registers it in `episode.props` for `<Prop25D />`.
 */
export async function resolveLiteralAssets(
  episode: EpisodeSpec,
  opts: AssetResolverOptions
): Promise<{ episode: EpisodeSpec; report: AssetResolutionReport }> {
  const dotEnv = loadDotEnv(opts.rootDir);
  const apiKey = opts.offline
    ? ''
    : opts.geminiApiKey || process.env.GEMINI_API_KEY || dotEnv.GEMINI_API_KEY || '';
  const imageModel =
    opts.geminiImageModel ||
    process.env.GEMINI_IMAGE_MODEL ||
    dotEnv.GEMINI_IMAGE_MODEL ||
    'gemini-2.5-flash-image';

  const forceSet = new Set(opts.forceRegenerateProps ?? []);
  const claritySet = new Set(opts.clarityBoostProps ?? []);

  const updated: EpisodeSpec = JSON.parse(JSON.stringify(episode));
  const report: AssetResolutionReport = {
    routed2DTemplates: [],
    generatedCharacters: [],
    generatedVariants: [],
    resolvedProps: [],
  };

  const concretePropsNeeded = new Set<string>();

  for (const chapter of updated.chapters) {
    for (const shot of chapter.shots) {
      const setSpec = updated.sets[shot.stage.setId];
      const stageState = setSpec?.states[shot.stage.state];
      const builtInProps = getVisibleStageBuiltInProps(
        shot.stage.setId,
        stageState?.visibleGroups ?? [],
        stageState?.hiddenGroups ?? [],
        setSpec
      );

      // 1. Ensure all cast members and variants referenced by shot.actors exist in episode.cast
      for (const actor of shot.actors) {
        if (!updated.cast[actor.characterId]) {
          const baseVar = buildAutoCharacterVariant(actor.characterId, actor.variant);
          const rig: CharacterRigSpec = {
            id: actor.characterId,
            displayName: actor.characterId.replace(/_/g, ' '),
            variants: { [actor.variant]: baseVar },
          };
          updated.cast[actor.characterId] = rig;
          report.generatedCharacters.push(actor.characterId);
        } else if (!updated.cast[actor.characterId].variants[actor.variant]) {
          const existingBase = Object.values(updated.cast[actor.characterId].variants)[0];
          updated.cast[actor.characterId].variants[actor.variant] = buildAutoCharacterVariant(
            actor.characterId,
            actor.variant,
            existingBase
          );
          report.generatedVariants.push(`${actor.characterId}:${actor.variant}`);
        }

        for (const act of actor.actions) {
          if (act.swapVariant && !updated.cast[actor.characterId].variants[act.swapVariant]) {
            const existingBase = Object.values(updated.cast[actor.characterId].variants)[0];
            updated.cast[actor.characterId].variants[act.swapVariant] = buildAutoCharacterVariant(
              actor.characterId,
              act.swapVariant,
              existingBase
            );
            report.generatedVariants.push(`${actor.characterId}:${act.swapVariant}`);
          }
        }
      }

      // 2. Collect concrete props explicitly mounted in shot.shotProps
      for (const sp of shot.shotProps ?? []) {
        concretePropsNeeded.add(sp.propId);
      }

      // 3. Classify literalChecklist.requiredProps -> 2D templates vs built-in stage props vs concrete Prop25D
      for (const reqProp of shot.literalChecklist.requiredProps) {
        if (TEXT_OR_DOC_PROP_REGEX.test(reqProp)) {
          if (!report.routed2DTemplates.includes(reqProp)) {
            report.routed2DTemplates.push(reqProp);
          }
          continue;
        }
        if (builtInProps.has(reqProp) || VFX_OR_ENV_PROP_REGEX.test(reqProp)) {
          continue;
        }
        // Concrete prop: ensure it is mounted in shotProps if not already present
        const alreadyMounted = (shot.shotProps ?? []).some((p) => p.propId === reqProp);
        if (!alreadyMounted && setSpec?.kind === 'procedural_r3f') {
          shot.shotProps = shot.shotProps ?? [];
          shot.shotProps.push({
            id: `${shot.id}_auto_${reqProp}`,
            propId: reqProp,
            slot: shot.actors.length > 0 ? 'hand_prop_R' : 'desk_surface',
            attachActorId: shot.actors[0]?.characterId,
            scale: 1,
            initiallyVisible: true,
            behaviors: [],
          });
        }
        concretePropsNeeded.add(reqProp);
      }
    }
  }

  // 4. Generate / register transparent PNG assets for all concrete props
  for (const propId of concretePropsNeeded) {
    const existingReg = updated.props[propId];
    const relAssetPath = existingReg?.assetPath ?? `assets/props/${propId}.png`;
    const relPublicPath = existingReg?.publicPath ?? `assets/props/${propId}.png`;
    const absAssetPath = path.join(opts.rootDir, relAssetPath);
    const absPublicPath = path.join(opts.rootDir, 'public', relPublicPath);
    const dims = existingReg
      ? { widthMeters: existingReg.widthMeters, heightMeters: existingReg.heightMeters }
      : estimatePropDimensions(propId);

    const needsGen =
      forceSet.has(propId) ||
      claritySet.has(propId) ||
      !fs.existsSync(absAssetPath) ||
      !fs.existsSync(absPublicPath);

    let mode: PropAssetSpec['sourceMode'] = 'existing';

    if (needsGen) {
      if (fs.existsSync(absAssetPath) && !forceSet.has(propId) && !claritySet.has(propId)) {
        fs.mkdirSync(path.dirname(absPublicPath), { recursive: true });
        fs.copyFileSync(absAssetPath, absPublicPath);
        mode = 'existing';
      } else if (apiKey && !claritySet.has(propId)) {
        const ok = await tryGenerateGeminiPropPng(propId, apiKey, imageModel, [absAssetPath, absPublicPath]);
        if (ok) {
          mode = 'gemini_image';
        } else {
          renderProgrammaticPropPng(propId, [absAssetPath, absPublicPath], {
            size: 512,
            clarityBoost: claritySet.has(propId),
          });
          mode = 'programmatic_fallback';
        }
      } else {
        renderProgrammaticPropPng(propId, [absAssetPath, absPublicPath], {
          size: 512,
          clarityBoost: claritySet.has(propId),
        });
        mode = 'programmatic_fallback';
      }
    }

    updated.props[propId] = {
      assetPath: relAssetPath.replace(/\\/g, '/'),
      publicPath: relPublicPath.replace(/\\/g, '/'),
      widthMeters: dims.widthMeters,
      heightMeters: dims.heightMeters,
      sourceMode: mode,
    };

    report.resolvedProps.push({
      propId,
      mode,
      assetPath: updated.props[propId].assetPath,
      publicPath: updated.props[propId].publicPath,
    });
  }

  return { episode: updated, report };
}
