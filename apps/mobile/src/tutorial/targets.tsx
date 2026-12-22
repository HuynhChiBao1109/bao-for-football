/**
 * What the guided tour can point at. The web tour looks for
 * data-tutorial="<name>" in the DOM; here a component says it is on screen by
 * wrapping itself in <Tut id="name"> (something to highlight) or by calling
 * useTutMark("name") (a fact like "the story screen is open").
 *
 * Only the focused screen counts: tabs stay mounted in the background.
 */
import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import type { ComponentRef } from 'react';

type ViewRef = ComponentRef<typeof View>;

export type TargetRect = { x: number; y: number; width: number; height: number };

type Entry = { node: () => ViewRef | null };

const registry = new Map<string, Set<Entry>>();

function add(id: string, entry: Entry) {
  let set = registry.get(id);
  if (!set) {
    set = new Set();
    registry.set(id, set);
  }
  set.add(entry);
  return () => {
    set.delete(entry);
    if (set.size === 0) registry.delete(id);
  };
}

export function hasTarget(id: string) {
  return registry.has(id);
}

/** Where the target is in the window, or null when it cannot be measured. */
export function measureTarget(id: string): Promise<TargetRect | null> {
  const entries = [...(registry.get(id) ?? [])];
  const node = entries.map((entry) => entry.node()).filter(Boolean).pop();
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

/** false inside a screen that is mounted but not the one being looked at. */
export const TutFocusContext = createContext(true);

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
  const key = toList(id).join('|');

  useEffect(() => {
    if (!active || !focused || !key) return;
    const removers = key.split('|').map((name) => add(name, { node: () => ref.current }));
    return () => removers.forEach((remove) => remove());
  }, [active, focused, key]);

  return (
    <View ref={ref} collapsable={false} style={style}>
      {children}
    </View>
  );
}
