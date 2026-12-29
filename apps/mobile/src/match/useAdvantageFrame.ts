import { useEffect, useRef, useState } from 'react';
import type { RenderedMatchSnapshot } from '@/hooks/useMatchMotion';
import type { MatchSnapshot } from '@/types';

/** Play goes on under the banner, and the frame of the foul lasts half a second: long enough to read. */
const SHOWN_MS = 2200;

/**
 * logic.md 25.52 LT4: the frame whose advantage (or late card) is announced
 * now. It stays for a while after its own frame, until the next one or until
 * the time is up; null when there is nothing to announce. 25.55: the referee
 * calls it when the offender has reached his man, not before.
 */
export function useAdvantageFrame(snapshot: RenderedMatchSnapshot): MatchSnapshot | null {
  const [shown, setShown] = useState<MatchSnapshot | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const kind = snapshot.foulContact?.pending ? null : (snapshot.highlight?.advantage?.kind ?? null);
  const frameKey = snapshot.frameId ?? snapshot.tick ?? 0;
  const latest = useRef(snapshot);
  latest.current = snapshot;

  useEffect(() => {
    if (!kind) return;
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    // Given after all: the foul's own banner takes over.
    setShown(kind === 'called_back' ? null : latest.current);
    if (kind === 'called_back') return;
    timer.current = setTimeout(() => {
      timer.current = null;
      setShown(null);
    }, SHOWN_MS);
  }, [frameKey, kind]);

  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );

  return shown;
}
