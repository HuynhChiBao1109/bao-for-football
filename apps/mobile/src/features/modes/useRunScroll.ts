import { useCallback, useEffect, useRef, type ComponentRef } from 'react';
import type { LayoutChangeEvent, ScrollView, View } from 'react-native';
import { space } from '@/theme';

type ScrollRef = ComponentRef<typeof ScrollView>;
type ViewRef = ComponentRef<typeof View>;
type Frame = { y: number; height: number };

/**
 * Brings the fixture to play into view. It moves once for each `key` (a
 * chapter and its open stage, an open country), not on every refetch, so the
 * list never jumps under a thumb.
 *
 * Wire it like this:
 *   scroll + onViewport   the scroll view
 *   list + onList         a direct child of the scroll view that holds the run
 *   section + onSection   optional: where the view should start (an open country)
 *   target + onTarget     optional: what must end up on screen (the cyan ticket)
 * `wants` says which of the two the current key has, so the hook waits for
 * their layout before it moves.
 */
export function useRunScroll(key: string, wants: { section?: boolean; target?: boolean }) {
  const wantsSection = Boolean(wants.section);
  const wantsTarget = Boolean(wants.target);
  const scroll = useRef<ScrollRef>(null);
  const list = useRef<ViewRef>(null);
  const section = useRef<ViewRef>(null);
  const target = useRef<ViewRef>(null);
  const box = useRef({ viewport: 0, listY: -1, sectionKey: '', targetKey: '', settled: null as string | null });

  const settle = useCallback(() => {
    const state = box.current;
    if (!key || state.settled === key || !state.viewport) return;

    const moveTo = (y: number) => {
      if (state.settled === key) return;
      const animated = state.settled !== null;
      state.settled = key;
      // One frame later: the scroll view has taken its new content size by then.
      requestAnimationFrame(() => scroll.current?.scrollTo({ y: Math.max(0, y), animated }));
    };

    if (!wantsSection && !wantsTarget) {
      moveTo(0);
      return;
    }
    const holder = list.current;
    if (!holder || state.listY < 0) return;
    if (wantsSection && state.sectionKey !== key) return;
    if (wantsTarget && state.targetKey !== key) return;

    // Measured against the list, not the scroll view: the same on every platform
    // whatever the scroll position is.
    const measure = (node: ViewRef | null, then: (frame: Frame | null) => void) => {
      if (!node) {
        then(null);
        return;
      }
      node.measureLayout(
        holder,
        (_x, y, _width, height) => then({ y, height }),
        () => then(null),
      );
    };

    measure(wantsSection ? section.current : null, (sectionFrame) => {
      measure(wantsTarget ? target.current : null, (targetFrame) => {
        const first = sectionFrame ?? targetFrame;
        const last = targetFrame ?? sectionFrame;
        if (!first || !last) return;
        const start = state.listY + first.y;
        const end = state.listY + last.y + last.height;
        if (end <= state.viewport) {
          // Whole on the first screen already.
          moveTo(0);
        } else if (end - start + space.lg * 2 <= state.viewport) {
          moveTo(start - space.lg);
        } else {
          // Taller than the screen: its end, where the play button is, wins.
          moveTo(end - state.viewport + space.lg);
        }
      });
    });
  }, [key, wantsSection, wantsTarget]);

  useEffect(() => {
    settle();
  }, [settle]);

  return {
    scroll,
    list,
    section,
    target,
    onViewport: (event: LayoutChangeEvent) => {
      box.current.viewport = event.nativeEvent.layout.height;
      settle();
    },
    onList: (event: LayoutChangeEvent) => {
      box.current.listY = event.nativeEvent.layout.y;
      settle();
    },
    onSection: () => {
      box.current.sectionKey = key;
      settle();
    },
    onTarget: () => {
      box.current.targetKey = key;
      settle();
    },
  };
}
