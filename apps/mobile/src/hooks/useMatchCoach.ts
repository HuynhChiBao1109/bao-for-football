/**
 * logic.md 7.10: the coach's side of a live match: what his team is trying to
 * do, his shouts, his formation, and what his last change did. Written for
 * mobile. The server tells him alone (room `user:<id>`), and only when
 * something changed; GET /matches/:id says it all again after a reconnect.
 */
import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { ESocketEvent } from '../enums/socket';
import type { TKey } from '../i18n/locales';
import { apiClient, type ApiError } from '../lib/apiClient';
import {
  addCoachEntry,
  coachEntryAt,
  normalizeCoachReport,
  SHOUT_COOLDOWN_FRAMES,
  type CoachEntry,
  type CoachFormation,
  type CoachShout,
} from '../lib/coachReport';
import type { MatchSnapshot, MatchState } from '../types';
import { useAuth } from './useAuth';
import { useSocketSession } from './useSocketSession';

type CoachCommand =
  | { type: 'shout'; payload: { shout: CoachShout } }
  | { type: 'formation'; payload: { formation: CoachFormation } };

type CoachPacket = {
  matchId?: number | string;
  simulationRunId?: string;
  frameId?: number;
  coach?: unknown;
} | null;

const NO_ENTRIES: readonly CoachEntry[] = [];

function useCoachCommand(matchId: string | undefined) {
  const { token } = useAuth();
  return useMutation<{ acceptedFrameId: number }, ApiError, CoachCommand>({
    mutationFn: async (command) => {
      const receipt = await apiClient(`/api/v1/matches/${matchId}/commands`, {
        method: 'POST',
        token,
        body: command,
      });
      return { acceptedFrameId: Number(receipt?.acceptedFrameId ?? 0) };
    },
  });
}

/** The server words its refusals itself; the three a coach can meet here have their own text. */
function refusalKey(error: ApiError | null): TKey | null {
  if (!error) return null;
  if (error.status === 429) return 'coach.refusal.tooSoon';
  return error.status === 400 || error.status === 404 || error.status === 409
    ? 'coach.refusal.ended'
    : 'coach.refusal.failed';
}

export function useMatchCoach({
  matchId,
  match,
  snapshot,
  side,
}: {
  matchId: string | undefined;
  match: MatchState | undefined;
  /** The engine frame on screen. */
  snapshot: MatchSnapshot | null;
  /** The side the user coaches; null when he owns neither team. */
  side: 'home' | 'away' | null;
}) {
  const { socket } = useSocketSession();
  const shout = useCoachCommand(matchId);
  const formation = useCoachCommand(matchId);
  const [entries, setEntries] = useState<readonly CoachEntry[]>(NO_ENTRIES);
  // Chosen in the tactics sheet, not sent yet.
  const [pickedFormation, setPickedFormation] = useState<CoachFormation | null>(null);
  const [accepted, setAccepted] = useState<{ runId: string | null; readyFrame: number } | null>(null);

  const frameId = Number(snapshot?.frameId ?? -1);
  const runId = snapshot?.simulationRunId ?? match?.simulationRunId ?? null;
  const shownFrame = useRef(frameId);
  useEffect(() => {
    shownFrame.current = frameId;
  }, [frameId]);

  // What the server knew when it was asked: the app was opened, or the connection came back.
  useEffect(() => {
    const report = normalizeCoachReport(match?.coach);
    if (!report) return;
    const answered = Number(match?.latestSnapshot?.frameId ?? -1);
    setEntries((current) =>
      addCoachEntry(
        current,
        { runId: match?.simulationRunId ?? null, frameId: answered, report },
        shownFrame.current,
      ),
    );
  }, [match]);

  useEffect(() => {
    if (!socket || !matchId) return undefined;
    const onCoach = (packet: CoachPacket) => {
      const report = normalizeCoachReport(packet?.coach);
      if (!report || String(packet?.matchId ?? matchId) !== matchId) return;
      const entry = { runId: packet?.simulationRunId ?? null, frameId: Number(packet?.frameId ?? -1), report };
      setEntries((current) => addCoachEntry(current, entry, shownFrame.current));
    };
    socket.on(ESocketEvent.MATCH_COACH, onCoach);
    return () => {
      socket.off(ESocketEvent.MATCH_COACH, onCoach);
    };
  }, [matchId, socket]);

  const entry = coachEntryAt(entries, runId, frameId);
  // The frames on screen run behind the server: the button knows the wait from the answer already.
  const acceptedReady = accepted && accepted.runId === runId ? accepted.readyFrame : 0;
  const readyFrame = Math.max(entry?.report.shoutReadyFrame ?? 0, acceptedReady) || null;

  return {
    /** False: he coaches neither team, and there is nothing to show. */
    isCoaching: side !== null,
    frameId,
    entry,
    readyFrame,
    isShouting: shout.isPending,
    shoutRefusal: refusalKey(shout.error),
    sendShout: (kind: CoachShout) =>
      shout.mutate(
        { type: 'shout', payload: { shout: kind } },
        {
          onSuccess: ({ acceptedFrameId }) =>
            setAccepted({ runId, readyFrame: acceptedFrameId + SHOUT_COOLDOWN_FRAMES }),
        },
      ),
    clearShoutRefusal: shout.reset,
    pickedFormation: pickedFormation === (entry?.report.formation ?? null) ? null : pickedFormation,
    pickFormation: setPickedFormation,
    isChangingFormation: formation.isPending,
    formationRefusal: refusalKey(formation.error),
    /** The formation last asked for, until the sheet is opened again. */
    sentFormation:
      formation.isSuccess && formation.variables.type === 'formation'
        ? formation.variables.payload.formation
        : null,
    changeFormation: (next: CoachFormation) =>
      formation.mutate({ type: 'formation', payload: { formation: next } }),
    clearFormation: formation.reset,
  };
}

export type MatchCoachState = ReturnType<typeof useMatchCoach>;
