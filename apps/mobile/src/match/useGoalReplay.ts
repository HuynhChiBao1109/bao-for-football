/**
 * When the goal is shown again (logic.md 21.4 TD8–TD10). The server goes on
 * meanwhile: the frames it sends wait in the buffer, the live match is held on
 * this screen (`held`), and afterwards it catches up with them.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { MatchSnapshot } from '@/types';
import type { PlaybackSpeed } from './frameTiming';
import { getReplayFrames, GOAL_REPLAY, recordFrame } from './replayFrames';

type Replay = {
  /** The frame of the celebration it belongs to: gone with that frame. */
  celebration: MatchSnapshot;
  frames: MatchSnapshot[];
  phase: 'waiting' | 'playing' | 'done';
};

export function useGoalReplay({
  snapshot,
  backlogMs,
  speed,
}: {
  /** The engine frame on screen. */
  snapshot: MatchSnapshot | null;
  backlogMs: number;
  speed: PlaybackSpeed;
}) {
  const historyRef = useRef<MatchSnapshot[]>([]);
  const [replay, setReplay] = useState<Replay | null>(null);
  const nowRef = useRef({ backlogMs, speed });
  nowRef.current = { backlogMs, speed };

  useEffect(() => {
    if (!snapshot) return undefined;
    historyRef.current = recordFrame(historyRef.current, snapshot);
    const frames =
      nowRef.current.backlogMs <= GOAL_REPLAY.maxBacklogMs ? getReplayFrames(historyRef.current) : null;
    if (!frames) return undefined;
    setReplay({ celebration: snapshot, frames, phase: 'waiting' });
    const timer = setTimeout(
      () =>
        setReplay((current) =>
          current?.celebration === snapshot && current.phase === 'waiting' ? { ...current, phase: 'playing' } : current,
        ),
      GOAL_REPLAY.cardMs / nowRef.current.speed,
    );
    return () => clearTimeout(timer);
  }, [snapshot]);

  const finish = useCallback(() => {
    setReplay((current) => (current ? { ...current, phase: 'done' } : current));
  }, []);

  // Another frame on screen (the match was restarted): the replay is over with its celebration.
  const current = replay && replay.celebration === snapshot ? replay : null;
  return {
    frames: current?.phase === 'playing' ? current.frames : null,
    held: current?.phase === 'playing',
    replayDone: current?.phase === 'done',
    finish,
  };
}
