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
import { findIdentityClash, identityOf, splitBenchAndWaiting } from '@/lib/squadIdentity';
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
  /** Rounded overall: decides which version of a footballer holds the bench place. */
  rating: number;
  /** Cannot go into the selected slot: wrong side of the goalkeeper rule, or a version clash. */
  blocked: boolean;
  /** The starter who already holds this footballer's place. */
  clash: UserPlayerCard | null;
  /** Where he starts now, when he is in the XI. */
  playsAt: string | null;
  /** He is the player of the selected slot. */
  current: boolean;
};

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
  ]);
}

const EMPTY_SIGNATURE = signatureOf(
  DEFAULT_FORMATION,
  FORMATION_SLOTS[DEFAULT_FORMATION],
  {},
  DEFAULT_TACTICS,
  NO_INSTRUCTIONS,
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
    const savedSlots = applyOverrides(FORMATION_SLOTS[saved.formation], saved.overrides);
    setSavedSignature(signatureOf(saved.formation, savedSlots, saved.lineup, loaded, savedInstructions));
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
  // logic.md 1.9 TU2: the tour waits for Loki in the XI (shown, not faked).
  const lokiInXi = startingLineup.some(({ card }) => card && identityOf(card) === 'loki');

  /**
   * Everyone, best for the selected slot first (as the web's roster), then
   * split the way a matchday squad is: the XI, the bench (one version per
   * footballer) and the versions left waiting (logic.md 6.5).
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
          rating: Math.round(overall),
          blocked: !canPlaceCardInSlot(card, selected) || Boolean(clash),
          clash,
          playsAt: slotOfPlayer.get(card.userPlayerId) ?? null,
          current: lineup[selected.slotId] === card.userPlayerId,
        };
      })
      .sort((a, b) => b.score * b.fit - a.score * a.fit || b.score - a.score);

    const order = new Map(ranked.map((row, index) => [row.card.userPlayerId, index]));
    const byOrder = (a: RosterRow, b: RosterRow) =>
      (order.get(a.card.userPlayerId) ?? 0) - (order.get(b.card.userPlayerId) ?? 0);

    const starters = ranked.filter((row) => slotOfPlayer.has(row.card.userPlayerId));
    const outside = ranked.filter((row) => !slotOfPlayer.has(row.card.userPlayerId));
    const split = splitBenchAndWaiting(
      outside,
      starters.map((row) => row.card),
    );

    return {
      total: cards.length,
      starters,
      bench: [...split.bench].sort(byOrder),
      waiting: [...split.waiting].sort((a, b) => byOrder(a.item, b.item)),
    };
  }, [cards, cardsById, lineup, selectedSlot.role, selectedSlot.slotId, slotRoleKey]);

  const dirty = signatureOf(formation, slots, lineup, tactics, instructions) !== savedSignature;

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

  /** Sends the slot's player back to the bench. */
  function removePlayer(slotId: string) {
    setLineup((prev) => (prev[slotId] ? { ...prev, [slotId]: null } : prev));
    setMessage(NO_MESSAGE);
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
    setMessage(NO_MESSAGE);
  }

  /**
   * Saves the XI together with the tactics. Needs 11 starters. Returns true when saved.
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
    if (lokiInXi) emitTutorialSignal('lineup-saved-with-loki');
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
    lokiInXi,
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
    removePlayer,
    autoFill,
    saveLineup,
  };
}

export type LineupEditor = ReturnType<typeof useLineupEditor>;
