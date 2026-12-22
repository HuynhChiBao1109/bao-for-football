/**
 * What the guided tour can point at. The web tour looks for
 * data-tutorial="<name>" in the DOM; here a component says it is on screen by
 * wrapping itself in <Tut id="name"> (something to highlight) or by calling
 * useTutMark("name") (a fact like "the story screen is open").
 *
 * Only the focused screen counts: tabs stay mounted in the background.
 */
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from 'react';
import { ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';

type ViewRef = ComponentRef<typeof View>;
type ScrollRef = ComponentRef<typeof ScrollView>;

export type TargetRect = { x: number; y: number; width: number; height: number };

type Entry = { node: () => ViewRef | null; reveal?: () => void };

const registry = new Map<string, Set<Entry>>();

function add(id: string, entry: Entry) {
  let set = registry.get(id);
  if (!set) {
    set = new Set();
    registry.set(id, set);
  }
  const owner = set;
  owner.add(entry);
  return () => {
    owner.delete(entry);
    if (owner.size === 0 && registry.get(id) === owner) registry.delete(id);
  };
}

function latest(id: string): Entry | null {
  const entries = [...(registry.get(id) ?? [])].filter((entry) => entry.node());
  return entries[entries.length - 1] ?? null;
}

export function hasTarget(id: string) {
  return registry.has(id);
}

/** Where the target is in the window, or null when it cannot be measured. */
export function measureTarget(id: string): Promise<TargetRect | null> {
  const node = latest(id)?.node();
  if (!node) return Promise.resolve(null);
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, 250);
    node.measureInWindow((x, y, width, height) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(width > 0 && height > 0 ? { x, y, width, height } : null);
    });
  });
}

/** Scrolls the target into view when it sits in a <Screen> that scrolls. */
export function revealTarget(id: string) {
  latest(id)?.reveal?.();
}

/** false inside a screen that is mounted but not the one being looked at. */
export const TutFocusContext = createContext(true);

/** The scrolling area a target lives in, so the tour can bring it into view. */
export const TutScrollContext = createContext<RefObject<ScrollRef | null> | null>(null);

function toList(id: string | string[] | undefined) {
  if (!id) return [];
  return Array.isArray(id) ? id : [id];
}

/** Marks a fact as true while the calling component is mounted and focused. */
export function useTutMark(id: string | string[] | undefined, active = true) {
  const focused = useContext(TutFocusContext);
  const key = toList(id).join('|');
  useEffect(() => {
    if (!active || !focused || !key) return;
    const removers = key.split('|').map((name) => add(name, { node: () => null }));
    return () => removers.forEach((remove) => remove());
  }, [active, focused, key]);
}

type TutProps = {
  id: string | string[] | undefined;
  /** Set false to stop being a target without unmounting. */
  active?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/** Wraps something the tour can highlight. */
export function Tut({ id, active = true, style, children }: TutProps) {
  const ref = useRef<ViewRef>(null);
  const focused = useContext(TutFocusContext);
  const scroller = useContext(TutScrollContext);
  const key = toList(id).join('|');

  useEffect(() => {
    if (!active || !focused || !key) return;
    const reveal = () => {
      const node = ref.current;
      const scroll = scroller?.current;
      if (!node || !scroll) return;
      try {
        node.measureLayout(
          scroll as unknown as ViewRef,
          (_x, y) => scroll.scrollTo({ y: Math.max(0, y - 140), animated: true }),
          () => undefined,
        );
      } catch {
        // Not measurable against this scroller: the tour falls back to a centred bubble.
      }
    };
    const removers = key.split('|').map((name) => add(name, { node: () => ref.current, reveal }));
    return () => removers.forEach((remove) => remove());
  }, [active, focused, key, scroller]);

  return (
    <View ref={ref} collapsable={false} style={style}>
      {children}
    </View>
  );
}
