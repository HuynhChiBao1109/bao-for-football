/**
 * logic.md 1.8 S12: at kickoff of a story match, one card per opponent star.
 * The button shows the next one; after the last the match plays. Drawn by the
 * match screen as a layer over everything (no Modal, no Portal).
 */
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { skillName } from '@/enums/skill';
import { useT } from '@/i18n';
import { BRAND_MARK_SOURCE } from '@/lib/referenceImage';
import { storyPositionLabel } from '@/lib/story';
import { color, MAX_WIDTH, space } from '@/theme';
import { useTutMark } from '@/tutorial/targets';
import type { StoryStarCard } from '@/types';
import { Button, GameImage, Slab, Txt } from '@/ui';
import { skillIcon } from './skills';

/** How far the bottom edge of the card rises to the right. */
const CARD_DROP = 26;

export function StarIntro({
  stars,
  opponentName,
  onDone,
}: {
  stars: StoryStarCard[];
  opponentName: string;
  onDone: () => void;
}) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const star = stars[Math.min(index, stars.length - 1)] ?? null;
  const isLast = index >= stars.length - 1;

  // The guided tour steps aside while a star is on screen.
  useTutMark('tutorial-blocker', Boolean(star));

  if (!star) return null;

  return (
    <View
      accessibilityViewIsModal
      accessibilityLabel={t('match.star.of', { team: opponentName })}
      // Nothing under the card can be pressed.
      onStartShouldSetResponder={() => true}
      style={[StyleSheet.absoluteFill, { paddingTop: insets.top, paddingBottom: insets.bottom }]}
    >
      <View style={[StyleSheet.absoluteFill, styles.veil]} />
      <ScrollView
        style={styles.column}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <StarCard
          key={index}
          star={star}
          opponentName={opponentName}
          count={stars.length > 1 ? `${index + 1}/${stars.length}` : null}
        />
        <Button
          size="lg"
          full
          label={isLast ? t('match.star.startMatch') : t('match.star.next')}
          onPress={() => (isLast ? onDone() : setIndex((value) => value + 1))}
        />
      </ScrollView>
    </View>
  );
}

/** The opponent's player: the away side is ink with white figures. */
function StarCard({
  star,
  opponentName,
  count,
}: {
  star: StoryStarCard;
  opponentName: string;
  /** "1/2", when there is more than one star. */
  count: string | null;
}) {
  const t = useT();
  const enter = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(enter, {
      toValue: 1,
      duration: 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [enter]);

  const position = storyPositionLabel(star.position);
  const skill = star.skill ? skillName(star.skill) : null;
  // The story's own line, shown as it arrives; the app's sentence only when the story has none.
  const intro = star.intro.trim() || t('match.star.introFallback', { team: opponentName });

  return (
    <Animated.View
      style={{
        opacity: enter,
        transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
      }}
    >
      <Slab shape="drop" drop={CARD_DROP} fill={color.deep} style={styles.card}>
        <View style={styles.head}>
          <View style={styles.fill}>
            <Txt variant="h1" tone="white" accessibilityRole="header">
              {star.name}
            </Txt>
            <Txt variant="small" tone="frost">
              {t('match.star.of', { team: opponentName })}
            </Txt>
          </View>
          {count ? (
            <Txt variant="figureSm" tone="frost">
              {count}
            </Txt>
          ) : null}
        </View>

        {star.rating || position ? (
          <View style={styles.facts}>
            {star.rating ? (
              <Txt variant="hero" tone="white" accessibilityLabel={t('match.star.ratingA11y', { rating: star.rating })}>
                {star.rating}
              </Txt>
            ) : null}
            {position ? (
              <Txt variant="figure" tone="white" style={styles.position}>
                {position}
              </Txt>
            ) : null}
          </View>
        ) : null}

        {skill ? (
          <View style={styles.skill}>
            <GameImage source={skillIcon(star.skill, star.skillSlug)} fallback={BRAND_MARK_SOURCE} size={28} />
            <Txt variant="small" tone="frost">
              Skill
            </Txt>
            <Txt variant="bodyStrong" tone="white" numberOfLines={1} style={styles.fill}>
              {skill}
            </Txt>
          </View>
        ) : (
          <Txt variant="small" tone="frost">
            {t('match.star.noSkill')}
          </Txt>
        )}

        <Txt variant="body" tone="white">
          {intro}
        </Txt>
      </Slab>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  veil: { backgroundColor: color.paper, opacity: 0.92 },
  column: { flex: 1, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: space.xl,
    paddingVertical: space.xl,
    gap: space.xl,
  },
  card: {
    paddingHorizontal: space.xl,
    paddingTop: space.xl,
    paddingBottom: space.xl + CARD_DROP,
    gap: space.md,
  },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  facts: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md },
  position: { paddingBottom: 8 },
  skill: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
