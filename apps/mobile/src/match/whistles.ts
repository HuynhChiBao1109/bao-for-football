/**
 * The referee's whistle. The web synthesises it live (playWhistle in
 * apps/web/src/MatchView.tsx); here the same three blasts are files made by
 * scripts/make-whistles.mjs and played with expo-audio. The timing rules are
 * the web's (useKickoffWhistle, useRefereeWhistles).
 *
 * Sound is never allowed to break the match: every call into the audio module
 * is guarded.
 */
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { useCallback, useEffect, useRef } from 'react';
import { getWhistleShare } from '@/hooks/useMatchMotion';
import type { MatchSnapshot } from '@/types';
import { MATCH_EVENT, STOPPAGE_EVENTS, WHISTLED_RESTARTS } from './matchEvents';

/** kickoff: 2 s, stoppage: 0.55 s, restart: 0.3 s. */
export type WhistleKind = 'kickoff' | 'stoppage' | 'restart';

const SOURCES: Record<WhistleKind, number> = {
  kickoff: require('../../assets/sounds/whistle-kickoff.wav'),
  stoppage: require('../../assets/sounds/whistle-stoppage.wav'),
  restart: require('../../assets/sounds/whistle-restart.wav'),
};

const KINDS = Object.keys(SOURCES) as WhistleKind[];

/**
 * T11: the restart whistle sounds this long before the set-up frame ends:
 * players stand still, the whistle, a short gap, then the kick.
 */
const RESTART_WHISTLE_LEAD_MS = 700;

/** Loads the three blasts while the match screen is open. Returns play(kind). */
export function useWhistlePlayer() {
  const playersRef = useRef<Partial<Record<WhistleKind, AudioPlayer>>>({});

  useEffect(() => {
    const players: Partial<Record<WhistleKind, AudioPlayer>> = {};
    try {
      setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
      for (const kind of KINDS) {
        players[kind] = createAudioPlayer(SOURCES[kind]);
      }
    } catch {
      // No audio on this device or build: the match plays silently.
    }
    playersRef.current = players;

    return () => {
      playersRef.current = {};
      for (const kind of KINDS) {
        try {
          players[kind]?.remove();
        } catch {
          // Already released.
        }
      }
    };
  }, []);

  return useCallback((kind: WhistleKind) => {
    try {
      const player = playersRef.current[kind];
      if (!player) return;
      // Rewind, then play: a player that has finished stays at its end.
      Promise.resolve(player.seekTo(0)).catch(() => undefined);
      player.play();
    } catch {
      // A whistle that does not sound is not worth an error.
    }
  }, []);
}

export function useKickoffWhistle(snapshot: MatchSnapshot | null, play: (kind: WhistleKind) => void) {
  const playedFrameRef = useRef<string | null>(null);

  useEffect(() => {
    if (!snapshot?.highlight?.kickoffWhistle) return;
    const frameKey = String(snapshot.frameId ?? snapshot.tick ?? 'kickoff');
    if (playedFrameRef.current === frameKey) return;
    playedFrameRef.current = frameKey;
    play('kickoff');
  }, [play, snapshot?.frameId, snapshot?.highlight?.kickoffWhistle, snapshot?.tick]);
}

/** logic.md 25.9 T9 / T11: the whistle that stops play, and the one before a set kick. */
export function useRefereeWhistles(snapshot: MatchSnapshot | null, play: (kind: WhistleKind) => void) {
  const previousRef = useRef<MatchSnapshot | null>(null);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!snapshot) return;
    const previous = previousRef.current;
    if (previous && (previous.frameId ?? previous.tick) === (snapshot.frameId ?? snapshot.tick)) return;
    previousRef.current = snapshot;
    // The set-up frame ended before its timer: the whistle still comes before the kick.
    if (restartTimerRef.current !== null) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
      play('restart');
    }
    if (!previous) return;
    const event = Number(snapshot.highlight?.event ?? -1);
    const previousEvent = Number(previous.highlight?.event ?? -1);
    // T9: play stops. A free kick or penalty given for a foul has had its whistle already.
    const followsStoppage = previousEvent === MATCH_EVENT.FOUL || previousEvent === MATCH_EVENT.OFFSIDE;
    // logic.md 25.39 OF3, 25.55: an offside is whistled when the offside player touches
    // the ball, a foul when the offender has reached his man, later in the frame. The
    // pitch says when (useMatchMotion's onWhistle).
    const whistledAtTouch = getWhistleShare(snapshot) > 0;
    if (STOPPAGE_EVENTS.has(event) && !whistledAtTouch && !(followsStoppage && event !== MATCH_EVENT.FOUL)) {
      play('stoppage');
    }
    // T11: players are in place and still; the referee whistles, then the kick.
    const holdMs = Number(snapshot.highlight?.restartHoldMs ?? 0);
    if (WHISTLED_RESTARTS.has(event) && holdMs > 0) {
      const frameMs = Number(snapshot.durationMs ?? 0);
      restartTimerRef.current = setTimeout(
        () => {
          restartTimerRef.current = null;
          play('restart');
        },
        Math.max(0, frameMs - Math.min(holdMs, RESTART_WHISTLE_LEAD_MS)),
      );
    }
  }, [play, snapshot]);

  useEffect(
    () => () => {
      if (restartTimerRef.current !== null) clearTimeout(restartTimerRef.current);
    },
    [],
  );
}
