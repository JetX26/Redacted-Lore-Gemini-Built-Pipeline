import type { ResolvedAnchor, WordToken } from '../schema/timeline';

export interface ParsedAnchorLocation {
  id: string;
  /** Exact character index in cleanText where the anchor sits (first non-space char after tag) */
  charIndex: number;
}

export interface ParsedScript {
  annotatedScript: string;
  cleanText: string;
  anchors: Record<string, ParsedAnchorLocation>;
  anchorOrder: string[];
}

export interface ElevenLabsCharAlignment {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
}

const ANCHOR_TAG_REGEX = /\[\[a:([a-z][a-z0-9_]*)\]\]/g;

/**
 * Parses named inline anchors (`[[a:anchor_id]]`) cleanly out of annotated narration prose.
 * Rejects any malformed or duplicate anchor markers.
 */
export function parseAnnotatedScript(annotatedScript: string): ParsedScript {
  const rawAnchors: Array<{ id: string; rawCleanPos: number }> = [];
  const seen = new Set<string>();
  let rawClean = '';
  let lastIdx = 0;

  for (const match of annotatedScript.matchAll(ANCHOR_TAG_REGEX)) {
    const matchIndex = match.index ?? 0;
    const anchorId = match[1];
    if (seen.has(anchorId)) {
      throw new Error(`Duplicate inline anchor ID found: [[a:${anchorId}]]`);
    }
    seen.add(anchorId);

    rawClean += annotatedScript.slice(lastIdx, matchIndex);
    rawAnchors.push({ id: anchorId, rawCleanPos: rawClean.length });
    lastIdx = matchIndex + match[0].length;
  }
  rawClean += annotatedScript.slice(lastIdx);

  if (/\[\[.*?\]\]/.test(rawClean)) {
    const bad = rawClean.match(/\[\[.*?\]\]/)?.[0];
    throw new Error(`Malformed or unsupported inline tag left in script: ${bad}`);
  }

  // Normalize consecutive whitespace to single spaces while tracking exact character index mapping
  const posMap = new Int32Array(rawClean.length + 1);
  let cleanText = '';
  let prevWasSpace = true; // trim leading whitespace

  for (let i = 0; i < rawClean.length; i++) {
    const ch = rawClean[i];
    const isSpace = /\s/.test(ch);
    posMap[i] = cleanText.length;
    if (isSpace) {
      if (!prevWasSpace) {
        cleanText += ' ';
        prevWasSpace = true;
      }
    } else {
      cleanText += ch;
      prevWasSpace = false;
    }
  }
  cleanText = cleanText.trimEnd();
  posMap[rawClean.length] = cleanText.length;

  const anchors: Record<string, ParsedAnchorLocation> = {};
  const anchorOrder: string[] = [];

  for (const ra of rawAnchors) {
    let idx = Math.min(posMap[ra.rawCleanPos], Math.max(0, cleanText.length - 1));
    // Advance past any space immediately following the tag so anchor locks to the start of its target word
    while (idx < cleanText.length - 1 && /\s/.test(cleanText[idx])) {
      idx++;
    }
    anchors[ra.id] = { id: ra.id, charIndex: idx };
    anchorOrder.push(ra.id);
  }

  return {
    annotatedScript,
    cleanText,
    anchors,
    anchorOrder,
  };
}

/**
 * Aggregates character-level ElevenLabs alignment arrays into word-level tokens.
 */
export function aggregateWordsFromAlignment(alignment: ElevenLabsCharAlignment): WordToken[] {
  const { characters, character_start_times_seconds: starts, character_end_times_seconds: ends } = alignment;
  if (characters.length !== starts.length || characters.length !== ends.length) {
    throw new Error(
      `Alignment array length mismatch: chars=${characters.length}, starts=${starts.length}, ends=${ends.length}`
    );
  }

  const words: WordToken[] = [];
  let curWord = '';
  let charStart = -1;
  let startSec = 0;
  let endSec = 0;

  const flush = (charEnd: number) => {
    if (!curWord) return;
    const dur = Math.max(0.01, endSec - startSec);
    words.push({
      index: words.length,
      word: curWord,
      charStart,
      charEnd,
      startSec,
      endSec,
      peakSec: startSec + dur * 0.35,
    });
    curWord = '';
    charStart = -1;
  };

  for (let i = 0; i < characters.length; i++) {
    const ch = characters[i];
    // Treat spaces and em-dashes as word separators (preserving hyphens inside compound words like copper-coil)
    const isBreak = /\s/.test(ch) || ch === '—';
    if (isBreak) {
      flush(i - 1);
    } else {
      if (charStart < 0) {
        charStart = i;
        startSec = starts[i];
      }
      curWord += ch;
      endSec = Math.max(endSec, ends[i]);
    }
  }
  flush(characters.length - 1);

  return words;
}

/**
 * Resolves every named [[a:anchor_id]] to exact word & timing metadata from aligned narration.
 */
export function resolveAnchors(
  parsed: ParsedScript,
  words: WordToken[]
): Record<string, ResolvedAnchor> {
  if (words.length === 0) {
    throw new Error('Cannot resolve anchors: alignment produced 0 words.');
  }

  const resolved: Record<string, ResolvedAnchor> = {};
  for (const id of parsed.anchorOrder) {
    const loc = parsed.anchors[id];
    // Find the word containing loc.charIndex, or the first word starting at/after loc.charIndex
    let targetWord = words.find((w) => loc.charIndex >= w.charStart && loc.charIndex <= w.charEnd);
    if (!targetWord) {
      targetWord = words.find((w) => w.charStart >= loc.charIndex) ?? words[words.length - 1];
    }

    const prevWord = targetWord.index > 0 ? words[targetWord.index - 1] : null;
    const prevWordEndSec = prevWord ? prevWord.endSec : null;
    const leadingGapSec = prevWordEndSec !== null ? Math.max(0, targetWord.startSec - prevWordEndSec) : targetWord.startSec;

    resolved[id] = {
      id,
      charIndex: loc.charIndex,
      wordIndex: targetWord.index,
      word: targetWord.word,
      startSec: targetWord.startSec,
      endSec: targetWord.endSec,
      peakSec: targetWord.peakSec,
      prevWordEndSec,
      leadingGapSec,
    };
  }

  return resolved;
}
