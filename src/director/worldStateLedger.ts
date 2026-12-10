import type {
  ShotSpec,
  WorldCharacterState,
  WorldStateSnapshot,
} from '../schema/episode';

export interface LedgerContinuityViolation {
  shotId: string;
  characterId?: string;
  code: 'VARIANT_REGRESSION' | 'INJURY_DROPPED' | 'PROP_LOSS_UNEXPLAINED';
  message: string;
}

const INJURY_VARIANT_PATTERN = /(scar|soot|singed|injured|wound|bandag|mud|burn)/i;

export function isPersistentStateVariant(variantName: string): boolean {
  return INJURY_VARIANT_PATTERN.test(variantName);
}

/**
 * Persistent cross-shot World-State Continuity Ledger.
 * Tracks every character's active costume/variant, injuries, location, carried props,
 * global time-of-day, and persistent scene flags so consecutive shots never drift or regress.
 */
export class WorldStateLedger {
  private timeOfDay: WorldStateSnapshot['timeOfDay'] = 'day';
  private activeSetId = 'street_exterior';
  private presentActorsBySet: Record<string, string[]> = {};
  private characters: Record<string, WorldCharacterState> = {};
  private activeProps = new Set<string>();
  private persistentFlags = new Set<string>();
  private history: WorldStateSnapshot[] = [];

  public setTimeOfDay(tod: WorldStateSnapshot['timeOfDay']): void {
    this.timeOfDay = tod;
  }

  public getTimeOfDay(): WorldStateSnapshot['timeOfDay'] {
    return this.timeOfDay;
  }

  public setActiveSet(setId: string): void {
    this.activeSetId = setId;
  }

  public getActiveSet(): string {
    return this.activeSetId;
  }

  public enterActorInSet(characterId: string, setId?: string): void {
    const targetSet = setId ?? this.activeSetId;
    // Remove actor from any other set they were previously standing in
    for (const [sid, list] of Object.entries(this.presentActorsBySet)) {
      if (sid !== targetSet) {
        this.presentActorsBySet[sid] = list.filter((id) => id !== characterId);
      }
    }
    const list = this.presentActorsBySet[targetSet] ?? [];
    if (!list.includes(characterId)) {
      list.push(characterId);
    }
    this.presentActorsBySet[targetSet] = list;
  }

  public exitActorFromSet(characterId: string, setId?: string): void {
    const targetSet = setId ?? this.activeSetId;
    const list = this.presentActorsBySet[targetSet];
    if (list) {
      this.presentActorsBySet[targetSet] = list.filter((id) => id !== characterId);
    }
  }

  public getPresentActors(setId?: string): string[] {
    const targetSet = setId ?? this.activeSetId;
    return [...(this.presentActorsBySet[targetSet] ?? [])];
  }

  public setPresentActors(actorIds: string[], setId?: string): void {
    const targetSet = setId ?? this.activeSetId;
    this.presentActorsBySet[targetSet] = [...new Set(actorIds)];
  }

  public ensureCharacter(characterId: string, defaultVariant = 'default', locationSetId?: string): WorldCharacterState {
    if (!this.characters[characterId]) {
      this.characters[characterId] = {
        variant: defaultVariant,
        injuries: [],
        locationSetId: locationSetId ?? this.activeSetId,
        carriedProps: [],
      };
    } else if (locationSetId) {
      this.characters[characterId].locationSetId = locationSetId;
    }
    return this.characters[characterId];
  }

  public getCharacterVariant(characterId: string, fallback = 'default'): string {
    return this.characters[characterId]?.variant ?? fallback;
  }

  public getCharacterCarriedProps(characterId: string): string[] {
    return [...(this.characters[characterId]?.carriedProps ?? [])];
  }

  public applyCharacterInjury(characterId: string, newVariant: string, injuryLabel: string): void {
    const ch = this.ensureCharacter(characterId, newVariant);
    ch.variant = newVariant;
    if (!ch.injuries.includes(injuryLabel)) {
      ch.injuries.push(injuryLabel);
    }
    this.persistentFlags.add(`${characterId}:${injuryLabel}`);
  }

  public grantPropToCharacter(characterId: string, propId: string): void {
    const ch = this.ensureCharacter(characterId);
    if (!ch.carriedProps.includes(propId)) {
      ch.carriedProps.push(propId);
    }
    this.activeProps.add(propId);
  }

  public registerActiveProp(propId: string): void {
    this.activeProps.add(propId);
  }

  public getActiveProps(): string[] {
    return [...this.activeProps];
  }

  public addFlag(flag: string): void {
    this.persistentFlags.add(flag);
  }

  public hasFlag(flag: string): boolean {
    return this.persistentFlags.has(flag);
  }

  public snapshot(shotId: string): WorldStateSnapshot {
    const snap: WorldStateSnapshot = {
      shotId,
      timeOfDay: this.timeOfDay,
      activeSetId: this.activeSetId,
      presentActors: this.getPresentActors(this.activeSetId),
      characters: JSON.parse(JSON.stringify(this.characters)),
      activeProps: [...this.activeProps],
      persistentFlags: [...this.persistentFlags],
    };
    this.history.push(snap);
    return snap;
  }

  public getHistory(): WorldStateSnapshot[] {
    return this.history;
  }
}

/**
 * Checks consecutive shots for unintended persistent World-State regressions
 * (e.g., an injured/scarred/sooted actor reverting to a clean variant without a heal/flashback flag).
 */
export function validateWorldStateContinuity(shots: ShotSpec[]): LedgerContinuityViolation[] {
  const violations: LedgerContinuityViolation[] = [];
  const stickyVariantByChar = new Map<string, { variant: string; acquiredInShot: string }>();

  for (const shot of shots) {
    const allowHeal = Boolean(
      shot.worldStateAfter?.persistentFlags?.some((f) => /(healed|flashback|time_skip|costume_change)/i.test(f))
    );

    for (const actor of shot.actors) {
      const priorSticky = stickyVariantByChar.get(actor.characterId);
      if (priorSticky && !allowHeal && !isPersistentStateVariant(actor.variant)) {
        violations.push({
          shotId: shot.id,
          characterId: actor.characterId,
          code: 'VARIANT_REGRESSION',
          message: `Actor "${actor.characterId}" regressed from persistent variant "${priorSticky.variant}" (acquired in ${priorSticky.acquiredInShot}) back to "${actor.variant}" in shot ${shot.id}.`,
        });
      }

      // Track if actor enters with a persistent state variant
      if (isPersistentStateVariant(actor.variant)) {
        stickyVariantByChar.set(actor.characterId, { variant: actor.variant, acquiredInShot: shot.id });
      }

      // Track mid-shot swapVariant into a persistent state variant
      for (const act of actor.actions) {
        if (act.swapVariant && isPersistentStateVariant(act.swapVariant)) {
          stickyVariantByChar.set(actor.characterId, { variant: act.swapVariant, acquiredInShot: shot.id });
        }
      }
    }

    // Also inspect worldStateAfter snapshot if present
    if (shot.worldStateAfter) {
      for (const [charId, charState] of Object.entries(shot.worldStateAfter.characters)) {
        if (charState.injuries.length > 0 && isPersistentStateVariant(charState.variant)) {
          stickyVariantByChar.set(charId, { variant: charState.variant, acquiredInShot: shot.id });
        }
      }
    }
  }

  return violations;
}
