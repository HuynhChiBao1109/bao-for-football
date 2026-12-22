import { useEffect, useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useT, type TFunction } from '@/i18n';
import { color, space } from '@/theme';
import type { StoryChapterView } from '@/types';
import { hapticTap, Icon, Slab, Txt } from '@/ui';

function chapterState(chapter: StoryChapterView, t: TFunction) {
  if (chapter.finished) return t('modes.chapterFinished');
  if (!chapter.unlocked) return t('modes.chapterLocked');
  return t('modes.chapterProgress', { cleared: chapter.clearedCount, total: chapter.stages.length });
}

/**
 * The chapters of the season, side by side. The chosen one carries the cyan
 * mark and shows its whole title: it is also the heading of the run below.
 */
export function ChapterStrip({
  chapters,
  activeKey,
  onPick,
}: {
  chapters: StoryChapterView[];
  activeKey: string;
  onPick: (key: string) => void;
}) {
  const t = useT();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const offsets = useRef(new Map<string, number>());
  const active = useRef(activeKey);
  const shown = useRef(false);

  useEffect(() => {
    active.current = activeKey;
    const x = offsets.current.get(activeKey);
    if (x !== undefined) scroll.current?.scrollTo({ x: Math.max(0, x - space.xl), animated: true });
  }, [activeKey]);

  return (
    <View style={styles.strip}>
      <ScrollView
        ref={scroll}
        horizontal
        accessibilityRole="tablist"
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        {chapters.map((chapter) => {
          const selected = chapter.key === activeKey;
          const state = chapterState(chapter, t);
          const ink = selected ? 'ink' : chapter.unlocked ? 'ash' : 'smoke';
          return (
            <Pressable
              key={chapter.key}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={t('modes.chapterTabA11y', {
                number: chapter.index + 1,
                title: chapter.title,
                state,
              })}
              onLayout={(event) => {
                const { x } = event.nativeEvent.layout;
                offsets.current.set(chapter.key, x);
                // Tabs move when the chosen one widens: keep it in view. No slide the first time.
                if (chapter.key === active.current) {
                  scroll.current?.scrollTo({ x: Math.max(0, x - space.xl), animated: shown.current });
                  shown.current = true;
                }
              }}
              onPress={() => {
                if (selected) return;
                hapticTap();
                onPick(chapter.key);
              }}
              style={({ pressed }) => [
                styles.tab,
                selected ? styles.tabSelected : null,
                pressed && !selected ? styles.tabPressed : null,
              ]}
            >
              <View style={styles.tabFace}>
                <Txt variant="h2" tone={ink}>
                  {chapter.index + 1}
                </Txt>
                <View style={styles.tabText}>
                  <Txt variant="bodyStrong" tone={ink} numberOfLines={1}>
                    {chapter.title}
                  </Txt>
                  <View style={styles.tabState}>
                    {chapter.finished ? (
                      <Icon name="check" size={13} tone="ok" />
                    ) : !chapter.unlocked ? (
                      <Icon name="lock-outline" size={13} tone="smoke" />
                    ) : null}
                    <Txt variant="micro" tone={chapter.unlocked ? 'ash' : 'smoke'} numberOfLines={1}>
                      {state}
                    </Txt>
                  </View>
                </View>
              </View>
              {selected ? <Slab shape="skew" fill={color.cyan} style={styles.marker} /> : <View style={styles.marker} />}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { borderBottomWidth: 1, borderBottomColor: color.line },
  content: { paddingHorizontal: space.xl, gap: space.xl },
  tab: { minWidth: 104, maxWidth: 168, minHeight: 56, paddingTop: space.xs, gap: space.sm, justifyContent: 'space-between' },
  tabSelected: { maxWidth: 300 },
  tabPressed: { opacity: 0.55 },
  tabFace: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  tabText: { flexShrink: 1, gap: 1 },
  tabState: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  marker: { width: 34, height: 5 },
});
