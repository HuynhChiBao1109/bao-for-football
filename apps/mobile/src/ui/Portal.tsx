import { createContext, Fragment, useContext, useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

/**
 * Sheets and dialogs render in <PortalHost>, above every screen but below the
 * guided tour. (A native Modal would cover the tour's spotlight.)
 *
 * Content inside a portal keeps the app-wide providers (auth, data, safe
 * area) but not the navigation context of the screen that opened it.
 */
type PortalApi = {
  set: (id: string, node: ReactNode) => void;
  remove: (id: string) => void;
};

type PortalItem = { id: string; node: ReactNode };

const PortalApiContext = createContext<PortalApi | null>(null);
const PortalItemsContext = createContext<PortalItem[]>([]);

export function PortalProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<PortalItem[]>([]);

  const api = useMemo<PortalApi>(
    () => ({
      set(id, node) {
        setItems((prev) => {
          const index = prev.findIndex((item) => item.id === id);
          if (index < 0) return [...prev, { id, node }];
          const next = prev.slice();
          next[index] = { id, node };
          return next;
        });
      },
      remove(id) {
        setItems((prev) => prev.filter((item) => item.id !== id));
      },
    }),
    [],
  );

  return (
    <PortalApiContext.Provider value={api}>
      <PortalItemsContext.Provider value={items}>{children}</PortalItemsContext.Provider>
    </PortalApiContext.Provider>
  );
}

/** Where portal content is drawn. Place it once, after the screens. */
export function PortalHost() {
  const items = useContext(PortalItemsContext);
  return (
    <View style={styles.host}>
      {items.map((item) => (
        <Fragment key={item.id}>{item.node}</Fragment>
      ))}
    </View>
  );
}

export function Portal({ children }: { children: ReactNode }) {
  const api = useContext(PortalApiContext);
  const id = useId();

  useEffect(() => {
    api?.set(id, children);
  });

  useEffect(() => () => api?.remove(id), [api, id]);

  return null;
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, pointerEvents: 'box-none' },
});
