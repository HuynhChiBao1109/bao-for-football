/**
 * logic.md 7.9 LA3 / LA7 / TH5: what the server says about the coach's
 * commands in a match, and each substitution it makes. Written for mobile.
 *
 * `match:command_accepted`, `match:command_rejected` and
 * `match:command_cancelled` go to the coach alone; `match:command_applied`
 * and `match:substitution` go to everybody in the match, a frame ahead of the
 * snapshot that shows them.
 */
import { useEffect, useRef } from 'react';
import { ESocketEvent } from '../enums/socket';
import { useSocketSession } from './useSocketSession';

export type MatchCommandNotice =
  | {
      kind: 'accepted';
      commandId: string;
      type: string;
      payload: unknown;
      /** LA3: waiting orders this one replaced. */
      replacedCommandIds: string[];
    }
  | { kind: 'applied'; commandId: string | null; type: string; side: 'home' | 'away' | null; frameId: number }
  | {
      kind: 'rejected';
      /** Missing when the command was refused before it got an id. */
      commandId: string | null;
      type: string | null;
      reason: string | null;
      message: string;
    }
  | { kind: 'cancelled'; commandId: string; type: string }
  /** TH5: one substitution of either side, made in `frameId`. */
  | { kind: 'substitution'; side: 'home' | 'away' | null; frameId: number };

type Packet = Record<string, unknown> | null | undefined;

function sameMatch(packet: Packet, matchId: string) {
  const packetMatchId = packet?.matchId;
  return packetMatchId === undefined || packetMatchId === null || String(packetMatchId) === matchId;
}

function sideOf(value: unknown) {
  return value === 'home' || value === 'away' ? value : null;
}

function textOf(value: unknown) {
  return typeof value === 'string' ? value : '';
}

/**
 * Calls `onNotice` for every command event of this match. The handler may
 * change between renders: the last one given is the one called.
 */
export function useMatchCommandFeed(matchId: string | undefined, onNotice: (notice: MatchCommandNotice) => void) {
  const { socket } = useSocketSession();
  const handler = useRef(onNotice);
  handler.current = onNotice;

  useEffect(() => {
    if (!socket || !matchId) return undefined;

    const onAccepted = (packet: Packet) => {
      const commandId = textOf(packet?.commandId);
      if (!sameMatch(packet, matchId) || !commandId) return;
      handler.current({
        kind: 'accepted',
        commandId,
        type: textOf(packet?.type),
        payload: packet?.payload,
        replacedCommandIds: Array.isArray(packet?.replacedCommandIds) ? packet.replacedCommandIds.map(String) : [],
      });
    };
    const onApplied = (packet: Packet) => {
      if (!sameMatch(packet, matchId)) return;
      handler.current({
        kind: 'applied',
        commandId: textOf(packet?.commandId) || null,
        type: textOf(packet?.type),
        side: sideOf(packet?.side),
        frameId: Number(packet?.frameId ?? -1),
      });
    };
    const onRejected = (packet: Packet) => {
      if (!sameMatch(packet, matchId)) return;
      handler.current({
        kind: 'rejected',
        commandId: textOf(packet?.commandId) || null,
        type: textOf(packet?.type) || null,
        reason: textOf(packet?.reason) || null,
        message: textOf(packet?.message),
      });
    };
    const onCancelled = (packet: Packet) => {
      const commandId = textOf(packet?.commandId);
      if (!sameMatch(packet, matchId) || !commandId) return;
      handler.current({ kind: 'cancelled', commandId, type: textOf(packet?.type) });
    };
    const onSubstitution = (packet: Packet) => {
      if (!sameMatch(packet, matchId)) return;
      handler.current({ kind: 'substitution', side: sideOf(packet?.side), frameId: Number(packet?.frameId ?? -1) });
    };

    socket.on(ESocketEvent.MATCH_COMMAND_ACCEPTED, onAccepted);
    socket.on(ESocketEvent.MATCH_COMMAND_APPLIED, onApplied);
    socket.on(ESocketEvent.MATCH_COMMAND_REJECTED, onRejected);
    socket.on(ESocketEvent.MATCH_COMMAND_CANCELLED, onCancelled);
    socket.on(ESocketEvent.MATCH_SUBSTITUTION, onSubstitution);

    return () => {
      socket.off(ESocketEvent.MATCH_COMMAND_ACCEPTED, onAccepted);
      socket.off(ESocketEvent.MATCH_COMMAND_APPLIED, onApplied);
      socket.off(ESocketEvent.MATCH_COMMAND_REJECTED, onRejected);
      socket.off(ESocketEvent.MATCH_COMMAND_CANCELLED, onCancelled);
      socket.off(ESocketEvent.MATCH_SUBSTITUTION, onSubstitution);
    };
  }, [matchId, socket]);
}
