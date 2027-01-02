/**
 * The lineup editor's state and rules, ported from the web's LineupPopup
 * (pages/ClubPage.tsx): formation, slot placement, who plays where, the
 * goalkeeper and one-version-per-footballer rules, auto-fill and saving.
 */
import { useEffect, useMemo, useState } from 'react';
import { usePlayerCards } from '@/hooks/usePlayerCards';
import { useSaveTactics, useTactics } from '@/hooks/useTactics';
import { t, useLanguage } from '@/i18n';
import {
  allowedRolesAtCoordinates,
  DEFAULT_FORMATION,
  FORMATION_SLOTS,
  LINEUP_POSITION_OPTIONS,
  normalizeLineupCoordinate,
  normalizePositionCode,
  roleAtCoordinates,
  roleToPosition,
  type EditableLineupRole,
  type LineupSlot,
  type LineupSlotOverride,
} from '@/lib/formations';
import { lineupPositionScore, playerOverall } from '@/lib/lineupRating';
import {
  cleanPlayerInstructions,
  diffTeamInstructions,
  withPlayerInstructions,
  type PlayerInstructions,
  type TeamPlayerInstructions,
} from '@/lib/playerInstructions';
import { autoBench, BENCH_LIMIT, benchAfterChange, cleanBench } from '@/lib/squadGroups';
import { findIdentityClash, identityOf, isDayOnePlayer } from '@/lib/squadIdentity';
import { DEFAULT_TACTICS } from '@/lib/tactics';
import { emitTutorialSignal } from '@/tutorial/tutorialSignals';
import type { Tactics, UserPlayerCard } from '@/types';
import { canPlaceCardInSlot, getSlotRejectMessage, positionFit } from './lineupRules';

type Lineup = Record<string, number | null>;
type SlotOverrides = Record<string, LineupSlotOverride>;

export type LineupMessage = { text: string; tone: 'error' | 'ok' };

export type StartingSlot = { slot: LineupSlot; card: UserPlayerCard | null };

/** One player of the list under the pitch, rated for the selected slot. */
export type RosterRow = {
  card: UserPlayerCard;
  /** Position score at the selected slot's role. */
  score: number;
  /** Position fit at the selected slot's role, 0.55 to 1. */
  fit: number;
  /** His overall at his own position. */
  overall: number;
  /** Cannot go into the selected slot: wrong side of the goalkeeper rule, or a version clash. */
  blocked: boolean;
  /** The starter who already holds this footballer's place. */
  clash: UserPlayerCard | null;
  /** Where he starts now, when he is in the XI. */
  playsAt: string | null;
  /** He is the player of the selected slot. */
  current: boolean;
};

/** logic.md 6.7: a player of the youth team, and who holds his footballer's place in the squad. */
export type YouthRow = { row: RosterRow; heldBy: UserPlayerCard | null };

const NO_CARDS: UserPlayerCard[] = [];
const NO_MESSAGE: LineupMessage = { text: '', tone: 'ok' };
const NO_INSTRUCTIONS: TeamPlayerInstructions = {};

/** What a saved tactics record means for the editor. */
function readSaved(loaded: Tactics) {
  const formation = FORMATION_SLOTS[loaded.formation] ? loaded.formation : DEFAULT_FORMATION;
  const formationSlots = FORMATION_SLOTS[formation];
  const loadedBySlot = new Map(loaded.lineup?.map((item) => [item.slotId, item]) ?? []);
  const lineup: Lineup = {};
  loaded.lineup?.forEach((item) => {
    lineup[item.slotId] = Number(item.userPlayerId);
  });
  const overrides: SlotOverrides = Object.fromEntries(
    formationSlots.map((slot) => {
      const saved = loadedBySlot.get(slot.slotId);
      const savedRole = normalizePositionCode(String(saved?.position || '').toUpperCase());
      const role =
        slot.slotId === 'gk'
          ? 'GK'
          : LINEUP_POSITION_OPTIONS.includes(savedRole as EditableLineupRole)
            ? savedRole
            : slot.role;
      const x = normalizeLineupCoordinate(saved?.x, slot.x);
      const y = normalizeLineupCoordinate(saved?.y, slot.y);
      return [slot.slotId, { role: roleAtCoordinates(slot.slotId, x, y, role), x, y }];
    }),
  );
  return { formation, lineup, overrides };
}

function applyOverrides(formationSlots: LineupSlot[], overrides: SlotOverrides): LineupSlot[] {
  return formationSlots.map((slot) => {
    const override = overrides[slot.slotId];
    return override ? { ...slot, ...override, label: override.role } : slot;
  });
}

function buildLineupPayload(slots: LineupSlot[], lineup: Lineup) {
  return slots
    .map((slot) => ({
      slotId: slot.slotId,
      position: roleToPosition(slot.role),
      userPlayerId: Number(lineup[slot.slotId] ?? 0),
      x: slot.x,
      y: slot.y,
    }))
    .filter((item) => item.userPlayerId > 0);
}

/** Everything a save would send, as one comparable string. */
function signatureOf(
  formation: string,
  slots: LineupSlot[],
  lineup: Lineup,
  tactics: Tactics,
  instructions: TeamPlayerInstructions,
  bench: number[] | null,
) {
  return JSON.stringify([
    formation,
    buildLineupPayload(slots, lineup).map((item) => [item.slotId, item.position, item.userPlayerId, item.x, item.y]),
    tactics.mentality,
    Number(tactics.defensiveWidth),
    Number(tactics.defensiveDepth),
    tactics.buildUpPlay,
    tactics.chanceCreation,
    Number(tactics.attackingWidth),
    Number(tactics.playersInBox),
    Number(tactics.corners),
    Number(tactics.freeKicks),
    tactics.playStyle ?? null,
    tactics.mode,
    tactics.gameplay,
    // logic.md 7.8: the player instructions are saved with the lineup.
    Object.keys(instructions)
      .sort()
      .map((id) => [id, cleanPlayerInstructions(instructions[id])]),
    // logic.md 6.7: who sits on the bench, whatever the order; null = left to the server.
    bench && [...bench].sort((a, b) => a - b),
  ]);
}

const EMPTY_SIGNATURE = signatureOf(
  DEFAULT_FORMATION,
  FORMATION_SLOTS[DEFAULT_FORMATION],
  {},
  DEFAULT_TACTICS,
  NO_INSTRUCTIONS,
  null,
);

export function useLineupEditor(teamId: string) {
  const tacticsQuery = useTactics(teamId || undefined);
  const cardsQuery = usePlayerCards();
  const saveTactics = useSaveTactics();
  const loaded = tacticsQuery.data;
  const cards = cardsQuery.data ?? NO_CARDS;

  const [formation, setFormation] = useState(DEFAULT_FORMATION);
  const [tactics, setTactics] = useState<Tactics>(DEFAULT_TACTICS);
  const [lineup, setLineup] = useState<Lineup>({});
  const [slotOverrides, setSlotOverrides] = useState<SlotOverrides>({});
  /** logic.md 7.8 PI8: by userPlayerId, so a player keeps his when he changes slot or leaves the XI. */
  const [instructions, setInstructions] = useState<TeamPlayerInstructions>(NO_INSTRUCTIONS);
  /** logic.md 6.7 SG2: the picked bench; null until the coach saves one, then it is worked out (GD3). */
  const [benchIds, setBenchIds] = useState<number[] | null>(null);
  const [selectedSlotId, setSelectedSlotId] = useState('gk');
  const [message, setMessage] = useState<LineupMessage>(NO_MESSAGE);
  const [savedSignature, setSavedSignature] = useState(EMPTY_SIGNATURE);

  const formationSlots = FORMATION_SLOTS[formation] ?? FORMATION_SLOTS[DEFAULT_FORMATION];
  const slots = useMemo(() => applyOverrides(formationSlots, slotOverrides), [formationSlots, slotOverrides]);

  useEffect(() => {
    if (!loaded) return;
    const saved = readSaved(loaded);
    setTactics(loaded);
    setFormation(saved.formation);
    setLineup(saved.lineup);
    setSlotOverrides(saved.overrides);
    const savedInstructions = loaded.instructions ?? NO_INSTRUCTIONS;
    setInstructions(savedInstructions);
    const savedBench = loaded.bench ?? null;
    setBenchIds(savedBench);
    const savedSlots = applyOverrides(FORMATION_SLOTS[saved.formation], saved.overrides);
    setSavedSignature(signatureOf(saved.formation, savedSlots, saved.lineup, loaded, savedInstructions, savedBench));
  }, [loaded]);

  useEffect(() => {
    setLineup((prev) => {
      const next: Lineup = {};
      formationSlots.forEach((slot) => {
        next[slot.slotId] = prev[slot.slotId] ?? null;
      });
      return next;
    });
    setSelectedSlotId((prev) =>
      formationSlots.some((slot) => slot.slotId === prev) ? prev : formationSlots[0].slotId,
    );
  }, [formationSlots]);

  const cardsById = useMemo(() => new Map(cards.map((card) => [card.userPlayerId, card])), [cards]);

  // A goalkeeper outside goal (or an outfield player in it) leaves the XI.
  useEffect(() => {
    setLineup((prev) => {
      let changed = false;
      const next = { ...prev };
      slots.forEach((slot) => {
        const card = next[slot.slotId] ? cardsById.get(Number(next[slot.slotId])) : null;
        if (card && !canPlaceCardInSlot(card, slot)) {
          next[slot.slotId] = null;
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [cardsById, slots]);

  const selectedSlot = slots.find((slot) => slot.slotId === selectedSlotId) ?? slots[0];
  const selectedSlotRoleOptions = allowedRolesAtCoordinates(selectedSlot.slotId, selectedSlot.x, selectedSlot.y);

  const startingLineup = useMemo<StartingSlot[]>(
    () =>
      slots.map((slot) => ({
        slot,
        card: lineup[slot.slotId] ? (cardsById.get(Number(lineup[slot.slotId])) ?? null) : null,
      })),
    [cardsById, lineup, slots],
  );
  const starterCount = slots.filter((slot) => lineup[slot.slotId]).length;
  // logic.md 1.9 TU2: the tour waits for Hao Steven in the XI (shown, not faked).
  /** Who sits on the bench now. */
  const bench = useMemo(() => {
    const starters = startingLineup.flatMap(({ card }) => (card ? [card] : []));
    return benchIds ? cleanBench(benchIds, starters, cardsById) : autoBench(cards, starters);
  }, [benchIds, cards, cardsById, startingLineup]);
  const dayOneInXi = startingLineup.some(({ card }) => card && isDayOnePlayer(card));

  /**
   * Everyone, best for the selected slot first, in the three groups of
   * logic.md 6.7: the XI, the bench and the youth team.
   */
  // Slot ids and roles only: the list does not change while a slot is merely dragged inside its zone.
  const slotRoleKey = slots.map((slot) => `${slot.slotId}:${slot.label}`).join('|');
  const roster = useMemo(() => {
    const slotOfPlayer = new Map<number, string>();
    slotRoleKey.split('|').forEach((entry) => {
      const [slotId, label] = entry.split(':');
      const playerId = Number(lineup[slotId] ?? 0);
      if (playerId > 0) slotOfPlayer.set(playerId, label);
    });
    const selected = { slotId: selectedSlot.slotId, role: selectedSlot.role };

    const ranked: RosterRow[] = cards
      .map((card) => {
        const clash = findIdentityClash(card, lineup, cardsById, selected.slotId);
        const overall = playerOverall(card);
        return {
          card,
          score: lineupPositionScore(card, selected.role),
          fit: positionFit(card, selected.role),
          overall,
          blocked: !canPlaceCardInSlot(card, selected) || Boolean(clash),
          clash,
          playsAt: slotOfPlayer.get(card.userPlayerId) ?? null,
          current: lineup[selected.slotId] === card.userPlayerId,
        };
      })
      .sort((a, b) => b.score * b.fit - a.score * a.fit || b.score - a.score);

    const starters = ranked.filter((row) => slotOfPlayer.has(row.card.userPlayerId));
    const seated = new Set(bench.map((card) => card.userPlayerId));
    // logic.md 6.5 S1–S2: one version of a footballer in the XI and on the bench.
    const holders = new Map([...starters.map((row) => row.card), ...bench].map((card) => [identityOf(card), card]));

    return {
      total: cards.length,
      starters,
      bench: ranked.filter((row) => seated.has(row.card.userPlayerId)),
      youth: ranked
        .filter((row) => !slotOfPlayer.has(row.card.userPlayerId) && !seated.has(row.card.userPlayerId))
        .map((row): YouthRow => ({ row, heldBy: holders.get(identityOf(row.card)) ?? null })),
    };
  }, [bench, cards, cardsById, lineup, selectedSlot.role, selectedSlot.slotId, slotRoleKey]);

  const dirty = signatureOf(formation, slots, lineup, tactics, instructions, benchIds) !== savedSignature;

  // "Saved" is news for a moment; a refusal stays until the next move.
  useEffect(() => {
    if (message.tone !== 'ok' || !message.text) return;
    const timer = setTimeout(() => setMessage(NO_MESSAGE), 4000);
    return () => clearTimeout(timer);
  }, [message]);

  // The message is a sentence kept in state: one written in the other language goes when the language changes.
  const language = useLanguage();
  useEffect(() => {
    setMessage(NO_MESSAGE);
  }, [language]);

  function selectSlot(slotId: string) {
    setSelectedSlotId(slotId);
  }

  function changeFormation(nextFormation: string) {
    const nextSlots = FORMATION_SLOTS[nextFormation];
    if (!nextSlots) return;
    setLineup((previous) => {
      const next: Lineup = {};
      const preservedIds = new Set<number>();
      nextSlots.forEach((slot) => {
        const playerId = Number(previous[slot.slotId] ?? 0);
        next[slot.slotId] = playerId > 0 ? playerId : null;
        if (playerId > 0) preservedIds.add(playerId);
      });

      const remainingIds = Object.values(previous)
        .map((playerId) => Number(playerId ?? 0))
        .filter((playerId) => playerId > 0 && !preservedIds.has(playerId));
      nextSlots.forEach((slot) => {
        if (next[slot.slotId]) return;
        let bestRemainingIndex = -1;
        let bestScore = Number.NEGATIVE_INFINITY;
        remainingIds.forEach((playerId, index) => {
          const card = cardsById.get(playerId);
          if (!card || !canPlaceCardInSlot(card, slot)) return;
          const score = lineupPositionScore(card, slot.role) * positionFit(card, slot.role);
          if (score > bestScore) {
            bestScore = score;
            bestRemainingIndex = index;
          }
        });
        if (bestRemainingIndex >= 0) {
          next[slot.slotId] = remainingIds.splice(bestRemainingIndex, 1)[0];
        }
      });
      return next;
    });
    setFormation(nextFormation);
    setSlotOverrides(
      Object.fromEntries(nextSlots.map((slot) => [slot.slotId, { role: slot.role, x: slot.x, y: slot.y }])),
    );
    setMessage(NO_MESSAGE);
  }

  /** Moves a slot and/or changes its role. x and y stay in 5-95; the role follows the zone. */
  function updateSlotOverride(slotId: string, update: Partial<LineupSlotOverride>) {
    const current = slots.find((slot) => slot.slotId === slotId);
    if (!current) return;
    const x = normalizeLineupCoordinate(update.x, current.x);
    const y = normalizeLineupCoordinate(update.y, current.y);
    const role = roleAtCoordinates(slotId, x, y, update.role ?? current.role);
    setSlotOverrides((previous) => {
      const before = previous[slotId];
      if (before && before.x === x && before.y === y && before.role === role) return previous;
      return { ...previous, [slotId]: { role, x, y } };
    });
  }

  function resetSlotPlacement(slotId: string) {
    const baseSlot = formationSlots.find((slot) => slot.slotId === slotId);
    if (!baseSlot) return;
    updateSlotOverride(slotId, { role: baseSlot.role, x: baseSlot.x, y: baseSlot.y });
  }

  /**
   * Puts a player into a slot (the selected one by default). A starter moved
   * this way swaps places with the player he replaces. Returns false when a
   * rule refuses it; the reason is in `message`.
   */
  function assignPlayer(playerId: number, targetSlotId = selectedSlotId, fromSlotId?: string | null) {
    const targetSlot = slots.find((slot) => slot.slotId === targetSlotId);
    const card = cardsById.get(playerId);
    if (!targetSlot || !card) return false;

    if (!canPlaceCardInSlot(card, targetSlot)) {
      setMessage({ text: getSlotRejectMessage(card, targetSlot), tone: 'error' });
      return false;
    }
    // logic.md 6.5 S1: a second version of a footballer cannot join the XI.
    const clash = findIdentityClash(card, lineup, cardsById, targetSlotId);
    if (clash) {
      setMessage({
        text: t('squad.errorSameFootballer', { name: card.name, other: clash.name }),
        tone: 'error',
      });
      return false;
    }

    const targetPlayerId = lineup[targetSlotId] ?? null;
    const sourceSlotId =
      fromSlotId ?? Object.keys(lineup).find((slotId) => lineup[slotId] === playerId) ?? null;
    const sourceSlot = sourceSlotId ? slots.find((slot) => slot.slotId === sourceSlotId) : null;
    const targetCard = targetPlayerId ? cardsById.get(Number(targetPlayerId)) : null;
    if (sourceSlot && targetCard && !canPlaceCardInSlot(targetCard, sourceSlot)) {
      setMessage({ text: getSlotRejectMessage(targetCard, sourceSlot), tone: 'error' });
      return false;
    }

    // A starter who only changes slot leaves nobody out; anyone else sends the replaced player off the pitch.
    if (!sourceSlotId) {
      setBenchIds(
        benchAfterChange(
          bench.map((item) => item.userPlayerId),
          playerId,
          targetPlayerId ? Number(targetPlayerId) : null,
        ),
      );
    }
    setLineup((prev) => {
      const next = { ...prev };

      Object.keys(next).forEach((slotId) => {
        if (next[slotId] === playerId) next[slotId] = null;
      });
      if (sourceSlotId && targetPlayerId && targetPlayerId !== playerId) {
        next[sourceSlotId] = Number(targetPlayerId);
      }
      next[targetSlotId] = playerId;
      return next;
    });
    setSelectedSlotId(targetSlotId);
    setMessage(NO_MESSAGE);
    return true;
  }

  /**
   * From the players screen: a starter is only shown (his slot is selected); anyone else goes into
   * the slot that suits him best, an empty one first, then the one with the weakest player in it.
   */
  function deployPlayer(playerId: number) {
    const card = cardsById.get(playerId);
    if (!card) return false;
    const own = Object.keys(lineup).find((slotId) => lineup[slotId] === playerId);
    if (own) {
      setSelectedSlotId(own);
      return true;
    }
    // His own footballer in another version can only be replaced where he stands (logic.md 6.5 S1).
    const open = startingLineup.filter(
      ({ slot }) => canPlaceCardInSlot(card, slot) && !findIdentityClash(card, lineup, cardsById, slot.slotId),
    );
    const worth = ({ slot, card: holder }: StartingSlot) =>
      holder ? lineupPositionScore(holder, slot.role) * positionFit(holder, slot.role) : -1;
    const [best] = open.sort(
      (a, b) => positionFit(card, b.slot.role) - positionFit(card, a.slot.role) || worth(a) - worth(b),
    );
    return assignPlayer(playerId, best?.slot.slotId ?? selectedSlotId);
  }

  /** Sends the slot's player back to the bench, or to the youth team when the bench is full. */
  function removePlayer(slotId: string) {
    const playerId = Number(lineup[slotId] ?? 0);
    if (playerId > 0) {
      setBenchIds(
        benchAfterChange(
          bench.map((card) => card.userPlayerId),
          null,
          playerId,
        ),
      );
    }
    setLineup((prev) => (prev[slotId] ? { ...prev, [slotId]: null } : prev));
    setMessage(NO_MESSAGE);
  }

  /** logic.md 6.7: a player goes up to the bench or down to the youth team. False when a rule refuses it. */
  function movePlayer(playerId: number, to: 'bench' | 'youth') {
    const card = cardsById.get(playerId);
    if (!card) return false;
    const ids = bench.map((item) => item.userPlayerId);
    if (to === 'youth') {
      setBenchIds(ids.filter((id) => id !== playerId));
      setMessage(NO_MESSAGE);
      return true;
    }
    const holder = [...startingLineup.map((item) => item.card), ...bench].find(
      (other) => other && identityOf(other) === identityOf(card),
    );
    if (holder) {
      setMessage({ text: t('squad.errorSameFootballer', { name: card.name, other: holder.name }), tone: 'error' });
      return false;
    }
    if (ids.length >= BENCH_LIMIT) {
      setMessage({ text: t('squad.errorBenchFull', { limit: BENCH_LIMIT }), tone: 'error' });
      return false;
    }
    setBenchIds([...ids, playerId]);
    setMessage(NO_MESSAGE);
    return true;
  }

  /** logic.md 7.8 IU1: replaces every instruction of one player (null: he has none). Saved with the lineup. */
  function setPlayerInstructions(userPlayerId: number, next: PlayerInstructions | null) {
    setInstructions((previous) => withPlayerInstructions(previous, userPlayerId, next));
    setMessage(NO_MESSAGE);
  }

  function autoFill() {
    const pool = [...cards];
    const next: Lineup = {};
    // logic.md 6.5 S3: one version per footballer.
    const pickedIdentities = new Set<string>();
    slots.forEach((slot) => {
      let bestIndex = 0;
      let bestScore = -1;
      pool.forEach((card, index) => {
        if (!canPlaceCardInSlot(card, slot)) return;
        if (pickedIdentities.has(identityOf(card))) return;
        const score = lineupPositionScore(card, slot.role) * positionFit(card, slot.role);
        if (score > bestScore) {
          bestScore = score;
          bestIndex = index;
        }
      });
      const picked = bestScore >= 0 ? pool.splice(bestIndex, 1)[0] : null;
      if (picked) pickedIdentities.add(identityOf(picked));
      next[slot.slotId] = picked?.userPlayerId ?? null;
    });
    setLineup(next);
    const starters = Object.values(next).flatMap((id) => {
      const card = id ? cardsById.get(id) : undefined;
      return card ? [card] : [];
    });
    setBenchIds(autoBench(cards, starters).map((card) => card.userPlayerId));
    setMessage(NO_MESSAGE);
  }

  /**
   * Saves the XI and the bench together with the tactics. Needs 11 starters. Returns true when saved.
   * `savedText` is what to say then; without it, that the lineup is saved.
   */
  async function saveLineup(savedText?: string) {
    const invalidSlot = slots.find((slot) => {
      const card = lineup[slot.slotId] ? cardsById.get(Number(lineup[slot.slotId])) : null;
      return card && !canPlaceCardInSlot(card, slot);
    });
    if (invalidSlot) {
      setMessage({ text: t('squad.errorInvalidSlot', { position: invalidSlot.label }), tone: 'error' });
      return false;
    }

    setMessage(NO_MESSAGE);
    try {
      await saveTactics.mutateAsync({
        teamId,
        ...tactics,
        formation,
        lineup: buildLineupPayload(slots, lineup),
        bench: bench.map((card) => card.userPlayerId),
        // logic.md 7.8 IA: only the players whose instructions changed; the
        // server checks them against the lineup of this same save (PI10).
        instructionsPatch: diffTeamInstructions(loaded?.instructions, instructions),
      });
    } catch (cause) {
      setMessage({
        text: (cause as Error)?.message || t('squad.errorSaveFailed'),
        tone: 'error',
      });
      return false;
    }
    setMessage({ text: savedText ?? t('squad.lineupSaved'), tone: 'ok' });
    if (dayOneInXi) emitTutorialSignal('lineup-saved-with-day-one');
    return true;
  }

  // A failed refresh keeps the data already on screen; only a first load that fails blocks the editor.
  const loadError: Error | null =
    (tacticsQuery.data === undefined ? tacticsQuery.error : null) ??
    (cardsQuery.data === undefined ? cardsQuery.error : null) ??
    null;

  return {
    isLoading: !loadError && (tacticsQuery.data === undefined || cardsQuery.data === undefined),
    loadError,
    reload: () => {
      void tacticsQuery.refetch();
      void cardsQuery.refetch();
    },
    cards,
    formation,
    tactics,
    setTactics,
    instructions,
    setPlayerInstructions,
    slots,
    lineup,
    selectedSlot,
    selectedSlotRoleOptions,
    selectedCard: startingLineup.find(({ slot }) => slot.slotId === selectedSlot.slotId)?.card ?? null,
    startingLineup,
    starterCount,
    dayOneInXi,
    roster,
    dirty,
    /** A refused move, a failed save, or "saved" (which goes once something changes again). */
    message: message.tone === 'ok' && dirty ? NO_MESSAGE : message,
    isSaving: saveTactics.isPending,
    selectSlot,
    changeFormation,
    updateSlotOverride,
    resetSlotPlacement,
    assignPlayer,
    deployPlayer,
    removePlayer,
    movePlayer,
    autoFill,
    saveLineup,
  };
}

export type LineupEditor = ReturnType<typeof useLineupEditor>;
