import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { CardMetal } from '@/components/CardMetal';
import { SKILL_META, skillName, type EPlayerSkill } from '@/enums/skill';
import { formatNumber, useLanguage, useT } from '@/i18n';
import { shirtNumberLabel } from '@/lib/kit';
import { playerOverall } from '@/lib/lineupRating';
import { PLAYER_STYLE_INFO, isPlayerStyleKey } from '@/lib/playerStyle';
import { BRAND_MARK_SOURCE, DEFAULT_PLAYER_SOURCE, resolveMedia, skillIconSource } from '@/lib/referenceImage';
import { color, gradeTint, space } from '@/theme';
import { Tut } from '@/tutorial/targets';
import type { SpecialSkill, UserPlayerCard } from '@/types';
import { Button, Enter, GameImage, hapticTap, Icon, Meter, Segmented, Shine, Txt, useCountUp, type IconName } from '@/ui';
import { gradeOf, levelProgress, playerImage, positionLabels, radarOf } from './playerDisplay';

type PaneTab = 'stats' | 'skills' | 'record';

const AXIS_ICON: Record<string, IconName> = {
  shoot: 'soccer',
  offense: 'sword',
  speed: 'run-fast',
  dribble: 'shoe-cleat',
  pass: 'swap-horizontal-bold',
  defense: 'shield-half-full',
};
const AXIS_ORDER = ['shoot', 'offense', 'speed', 'dribble', 'pass', 'defense'];
const CELLS = [0, 1, 2, 3, 4, 5, 6, 7];

/** A value out of 100 as eight leaning cells. */
function CellBar({ value }: { value: number }) {
  return (
    <View style={styles.cells}>
      {CELLS.map((cell) => {
        const share = Math.max(0, Math.min(1, (value / 100) * CELLS.length - cell));
        return (
          <View key={cell} style={styles.cell}>
            <View style={[styles.cellFill, { width: `${Math.round(share * 100)}%` }]} />
          </View>
        );
      })}
    </View>
  );
}

function skillIcon(skill: SpecialSkill) {
  const meta = SKILL_META[skill.id as EPlayerSkill];
  return skillIconSource(skill.name) ?? (meta ? resolveMedia(meta.image) : null);
}

/** His picture as a big card of his own metal. A tap opens the whole profile. */
function BigCard({ card, width, height, onOpen }: { card: UserPlayerCard; width: number; height: number; onOpen: () => void }) {
  const t = useT();
  const language = useLanguage();
  const total = Math.round(playerOverall(card));
  const counted = Math.round(useCountUp(total, { fromZero: true }));
  const { rank, tint, stars } = gradeOf(total);
  const progress = levelProgress(card);
  const style = isPlayerStyleKey(card.playStyle) ? PLAYER_STYLE_INFO[card.playStyle][language] : null;
  const edge = gradeTint[tint].edge;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('players.roster.openProfileA11y', { name: card.name, total, grade: rank })}
      onPress={() => {
        hapticTap();
        onOpen();
      }}
      style={({ pressed }) => [{ width, height }, pressed ? styles.pressed : null]}
    >
      <CardMetal width={width} height={height} tint={tint} cut={16} />
      <View style={styles.portrait}>
        <Enter from="right">
          <GameImage source={playerImage(card)} fallback={DEFAULT_PLAYER_SOURCE} size={height - 4} width={width - 4} fit="cover" />
        </Enter>
      </View>
      <CardMetal width={width} height={height} tint={tint} cut={16} over />
      {tint === 'gold' ? <Shine every={4200} /> : null}

      <View style={styles.badge}>
        <Txt variant="hero" style={{ color: edge }}>
          {rank}
        </Txt>
        <View style={styles.stars}>
          {Array.from({ length: stars }, (_, index) => (
            <Icon key={index} name="star" size={13} tone="gold" />
          ))}
        </View>
        <View style={styles.positions}>
          <Txt variant="smallStrong" tone="white" numberOfLines={1}>
            {positionLabels(card).slice(0, 3).join(' / ') || '—'}
          </Txt>
        </View>
      </View>

      <View style={styles.identity}>
        <Txt variant="h2" tone="white" numberOfLines={2}>
          {card.name}
        </Txt>
        <Txt variant="small" tone="frost" numberOfLines={1}>
          {[card.shirtNumber ? t('players.detail.shirtStatus', { number: card.shirtNumber }) : null, style]
            .filter(Boolean)
            .join(', ') || t('players.style.none')}
        </Txt>
        <View style={styles.levelRow}>
          <View style={styles.level}>
            <Txt variant="smallStrong" tone="white" numberOfLines={1}>
              {t('players.roster.levelOf', { level: progress.level, max: progress.maxLevel })}
            </Txt>
            <Meter value={progress.share} height={5} tone={progress.isMax ? 'gold' : 'cyan'} />
          </View>
          <View>
            <Txt variant="micro" tone="frost">
              {t('players.roster.overallColumn')}
            </Txt>
            <Txt variant="h1" tone="goldInk" style={styles.total}>
              {counted}
            </Txt>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

function Stats({ card }: { card: UserPlayerCard }) {
  const axes = radarOf(card);
  const skills = card.skills ?? [];
  return (
    <View style={styles.rows}>
      {AXIS_ORDER.flatMap((key) => axes.filter((axis) => axis.key === key)).map((axis) => (
        <View key={axis.key} accessible accessibilityLabel={`${axis.label} ${axis.value}`} style={styles.stat}>
          <Icon name={AXIS_ICON[axis.key] ?? 'star'} size={20} tone="cyanInk" />
          <View style={styles.statBody}>
            <Txt variant="small" numberOfLines={1}>
              {axis.label}
            </Txt>
            <CellBar value={axis.value} />
          </View>
          <Txt variant="figure" style={styles.statValue}>
            {axis.value}
          </Txt>
        </View>
      ))}
      {skills.length > 0 ? (
        <View style={styles.skillRow}>
          {skills.slice(0, 3).map((skill) => (
            <View key={skill.id} style={styles.skillTile}>
              <GameImage source={skillIcon(skill)} fallback={BRAND_MARK_SOURCE} size={38} />
              <Txt variant="micro" tone="frost" center numberOfLines={2}>
                {skillName(skill.id) ?? skill.name}
              </Txt>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Skills({ skills }: { skills: SpecialSkill[] }) {
  const t = useT();
  if (skills.length === 0) {
    return (
      <Txt variant="small" tone="ash">
        {t('players.roster.noSkills')}
      </Txt>
    );
  }
  return (
    <View style={styles.rows}>
      {skills.map((skill) => (
        <View key={skill.id} style={styles.skill}>
          <GameImage source={skillIcon(skill)} fallback={BRAND_MARK_SOURCE} size={38} />
          <View style={styles.skillText}>
            <Txt variant="smallStrong">{skillName(skill.id) ?? skill.name}</Txt>
            <Txt variant="small" tone="ash">
              {skill.description || t('players.detail.skillFallback')}
            </Txt>
          </View>
        </View>
      ))}
    </View>
  );
}

/** logic.md 22.2 TK6, in short. */
function Record({ card }: { card: UserPlayerCard }) {
  const t = useT();
  const totals = card.matchTotals;
  const passes = totals?.passes ?? 0;
  const rows = [
    { label: t('players.detail.recordMatches'), value: formatNumber(totals?.matches ?? 0) },
    { label: t('players.detail.recordGoals'), value: formatNumber(totals?.goals ?? 0) },
    { label: t('players.detail.recordAssists'), value: formatNumber(totals?.assists ?? 0) },
    {
      label: t('players.detail.recordPassRate'),
      value: passes > 0 ? `${Math.round(((totals?.passesCompleted ?? 0) / passes) * 100)}%` : '—',
    },
    { label: t('players.detail.recordDribbles'), value: formatNumber(totals?.dribbles ?? 0) },
  ];
  return (
    <View>
      {rows.map((row) => (
        <View key={row.label} accessible accessibilityLabel={`${row.label}: ${row.value}`} style={styles.record}>
          <Txt variant="small" tone="ash" style={styles.skillText}>
            {row.label}
          </Txt>
          <Txt variant="figure">{row.value}</Txt>
        </View>
      ))}
    </View>
  );
}

/** The chosen player of the list: his card, his figures, and the two things to do with him. */
export function PlayerPane({
  card,
  width,
  height,
  onOpen,
  onDeploy,
}: {
  card: UserPlayerCard;
  width: number;
  height: number;
  onOpen: (userPlayerId: number) => void;
  onDeploy: (userPlayerId: number) => void;
}) {
  const t = useT();
  const [tab, setTab] = useState<PaneTab>('stats');
  useEffect(() => setTab('stats'), [card.userPlayerId]);
  const cardHeight = Math.round(Math.min(width * 1.36, Math.max(210, height * 0.47)));
  const inner = width - space.sm * 2;
  const open = () => onOpen(card.userPlayerId);

  return (
    <View style={[styles.pane, { width }]}>
      <ScrollView key={card.userPlayerId} showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <BigCard card={card} width={inner} height={cardHeight} onOpen={open} />
        <Segmented
          compact
          value={tab}
          onChange={setTab}
          options={[
            { value: 'stats', label: t('players.detail.attributes') },
            { value: 'skills', label: t('players.detail.skills') },
            { value: 'record', label: t('players.detail.record') },
          ]}
        />
        {tab === 'stats' ? <Stats card={card} /> : tab === 'skills' ? <Skills skills={card.skills ?? []} /> : <Record card={card} />}
      </ScrollView>
      <View style={styles.actions}>
        {/* logic.md 1.9: the upgrade tour opens the profile of the player with points from here. */}
        <Tut id="roster-upgrade-player" style={styles.action}>
          <Button
            full
            size="sm"
            label={t('players.roster.upgrade')}
            accessibilityLabel={t('players.roster.upgradeA11y', { name: card.name })}
            shine={Number(card.currentPoints ?? 0) > 0}
            onPress={open}
          />
        </Tut>
        <View style={styles.action}>
          <Button
            full
            size="sm"
            variant="quiet"
            label={t('players.roster.deploy')}
            accessibilityLabel={t('players.roster.deployA11y', { name: card.name })}
            onPress={() => onDeploy(card.userPlayerId)}
          />
        </View>
      </View>
    </View>
  );
}

/** "9" for the small line of a list card, or nothing. */
export function numberPrefix(card: UserPlayerCard) {
  return card.shirtNumber ? `${shirtNumberLabel(card.shirtNumber)} ` : '';
}

const styles = StyleSheet.create({
  pane: { backgroundColor: color.panel, borderWidth: 1, borderColor: color.line },
  scroll: { padding: space.sm, paddingBottom: space.md, gap: space.md },
  pressed: { opacity: 0.85 },
  portrait: { position: 'absolute', left: 2, top: 2, right: 2, bottom: 2, overflow: 'hidden' },
  badge: { position: 'absolute', left: space.md, top: space.sm, alignItems: 'flex-start' },
  stars: { flexDirection: 'row' },
  positions: { marginTop: 4, paddingHorizontal: 6, paddingVertical: 1, backgroundColor: color.scrim },
  identity: { position: 'absolute', left: space.md, right: space.md, bottom: space.sm },
  levelRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md },
  level: { flex: 1, gap: 3, paddingBottom: 6 },
  total: { minWidth: 38, textAlign: 'right' },
  rows: { gap: space.sm },
  stat: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  statBody: { flex: 1, gap: 2 },
  statValue: { width: 28, textAlign: 'right' },
  cells: { flexDirection: 'row', gap: 2, paddingHorizontal: 2 },
  cell: { flex: 1, height: 7, backgroundColor: color.line, transform: [{ skewX: '-20deg' }] },
  cellFill: { height: 7, backgroundColor: color.cyan },
  skillRow: { flexDirection: 'row', justifyContent: 'space-around', paddingTop: space.sm },
  skillTile: { width: '32%', alignItems: 'center', gap: 2 },
  skill: { flexDirection: 'row', gap: space.sm },
  skillText: { flex: 1 },
  record: { flexDirection: 'row', alignItems: 'center', minHeight: 36, borderBottomWidth: 1, borderBottomColor: color.line },
  actions: { flexDirection: 'row', gap: space.xs, padding: space.sm, borderTopWidth: 1, borderTopColor: color.line },
  action: { flex: 1 },
});
