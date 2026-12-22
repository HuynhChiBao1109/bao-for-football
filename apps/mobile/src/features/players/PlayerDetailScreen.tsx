import { useRouter } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { PlayerStyleBadge, PlayerStyleDetail } from '@/components/PlayerStyleBadge';
import { TrainingCardPanel } from '@/components/TrainingCards';
import { SKILL_META, skillName, type EPlayerSkill } from '@/enums/skill';
import { usePlayerCards } from '@/hooks/usePlayerCards';
import { useShop } from '@/hooks/useShop';
import { preferredFootLabel, weakFootLabel } from '@/lib/playerFoot';
import { MAX_PLAYER_LEVEL } from '@/lib/playerProgress';
import {
  BRAND_MARK_SOURCE,
  DEFAULT_CLUB_SOURCE,
  DEFAULT_COUNTRY_SOURCE,
  DEFAULT_PLAYER_SOURCE,
  resolveClubImage,
  resolveCountryImage,
  resolveMedia,
  skillIconSource,
} from '@/lib/referenceImage';
import { color, radius, space } from '@/theme';
import { Tut, useTutMark } from '@/tutorial/targets';
import type { SpecialSkill, UserPlayerCard } from '@/types';
import {
  Button,
  EmptyState,
  GameImage,
  hapticTap,
  Icon,
  Loading,
  Meter,
  Notice,
  Screen,
  ScreenHeader,
  Sheet,
  Slab,
  Txt,
} from '@/ui';
import { AllocateSheet } from './AllocateSheet';
import { LevelBar } from './LevelBar';
import {
  overallOf,
  playerImage,
  positionLabels,
  radarOf,
  rankOf,
  STAT_GROUPS,
  STAT_LABELS,
  statOf,
  storedPosition,
} from './playerDisplay';
import { PlayerRadar } from './PlayerRadar';
import { ShirtNumberSheet } from './ShirtNumberSheet';

/** Tells the guided tour that a player profile is the screen being looked at. */
function DetailMark() {
  useTutMark('player-detail');
  return null;
}

function Identity({ card }: { card: UserPlayerCard }) {
  const total = overallOf(card);
  const positions = positionLabels(card);
  const primary = positions[0] ?? '—';
  const others = positions.slice(1);

  return (
    <Tut id="player-detail-id">
      <Slab shape="drop" drop={28} fill={color.cyan} style={styles.hero}>
        <View style={styles.heroText}>
          <View style={styles.heroFigures}>
            <Txt variant="hero" tone="ink" accessibilityLabel={`Tổng chỉ số ${total}`}>
              {total}
            </Txt>
            <Txt variant="h1" tone="ink" accessibilityLabel={`Vị trí ${primary}`}>
              {primary}
            </Txt>
          </View>
          <Txt variant="bodyStrong" tone="ink">
            Tổng chỉ số hạng {rankOf(total)}
            {card.age ? `, ${card.age} tuổi` : ''}
          </Txt>
          {others.length > 0 ? (
            <Txt variant="small" tone="ink">
              Đá được cả {others.join(', ')}
            </Txt>
          ) : null}
        </View>
        <GameImage
          source={playerImage(card)}
          fallback={DEFAULT_PLAYER_SOURCE}
          size={108}
          label={`Ảnh ${card.name}`}
          style={styles.portrait}
        />
      </Slab>
      <View style={styles.level}>
        <LevelBar card={card} />
        <PlayerStyleBadge style={card.playStyle} position={storedPosition(card)} showEmpty />
      </View>
    </Tut>
  );
}

function ActionRow({
  title,
  detail,
  status,
  onPress,
  below,
}: {
  title: string;
  detail: string;
  status: string;
  onPress: () => void;
  /** Sits under another row: the hairline between them is drawn once. */
  below?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${status}`}
      onPress={() => {
        hapticTap();
        onPress();
      }}
      style={({ pressed }) => [styles.action, below ? styles.actionBelow : null, pressed ? styles.pressed : null]}
    >
      <View style={styles.actionText}>
        <Txt variant="title" numberOfLines={1}>
          {title}
        </Txt>
        <Txt variant="small" tone="ash" numberOfLines={1}>
          {detail}
        </Txt>
      </View>
      <Txt variant="smallStrong" tone="ash" numberOfLines={1}>
        {status}
      </Txt>
      <Icon name="chevron-right" size={22} tone="smoke" />
    </Pressable>
  );
}

function StatGroups({ card }: { card: UserPlayerCard }) {
  return (
    <Tut id="player-detail-stats" style={styles.groups}>
      {STAT_GROUPS.map((group) => (
        <View key={group.title}>
          <Txt variant="h3" style={styles.groupTitle}>
            {group.title}
          </Txt>
          {group.items.map((key) => {
            const value = statOf(card, key);
            const growth = Number(card.growthStats?.[key] ?? 0);
            return (
              <View
                key={key}
                accessible
                accessibilityLabel={`${STAT_LABELS[key]} ${value}${growth > 0 ? `, tăng ${growth} nhờ lên cấp` : ''}`}
                style={styles.stat}
              >
                <Txt variant="small" numberOfLines={1} style={styles.statLabel}>
                  {STAT_LABELS[key]}
                </Txt>
                <View style={styles.statBar}>
                  <Meter value={value / 100} height={4} />
                </View>
                <Txt variant="figure" style={styles.statValue}>
                  {value}
                </Txt>
                <Txt variant="figureSm" tone="ok" style={styles.statGrowth}>
                  {growth > 0 ? `+${growth}` : ''}
                </Txt>
              </View>
            );
          })}
        </View>
      ))}
    </Tut>
  );
}

function skillIcon(skill: SpecialSkill) {
  const meta = SKILL_META[skill.id as EPlayerSkill];
  return skillIconSource(skill.name) ?? (meta ? resolveMedia(meta.image) : null);
}

function Skills({ skills }: { skills: SpecialSkill[] }) {
  if (skills.length === 0) return null;
  return (
    <View style={styles.section}>
      <Txt variant="h2" accessibilityRole="header">
        Kỹ năng
      </Txt>
      {skills.map((skill) => {
        const name = skillName(skill.id) ?? skill.name;
        return (
          <View key={skill.id} style={styles.skill}>
            <GameImage source={skillIcon(skill)} fallback={BRAND_MARK_SOURCE} size={48} />
            <View style={styles.skillText}>
              <Txt variant="title" numberOfLines={1}>
                {name}
              </Txt>
              <Txt variant="small" tone="ash">
                {skill.description || 'Tự kích hoạt khi thanh nộ của cầu thủ trong trận đầy.'}
              </Txt>
            </View>
          </View>
        );
      })}
    </View>
  );
}

function FactRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.fact}>
      <Txt variant="small" tone="ash" style={styles.factLabel}>
        {label}
      </Txt>
      <View style={styles.factValue}>{children}</View>
    </View>
  );
}

/** logic.md 25.38: strong foot and the weak-foot level (pips out of 5), club and country. */
function Facts({ card }: { card: UserPlayerCard }) {
  const foot = preferredFootLabel(card.preferredFoot);
  const weak = weakFootLabel(card.weakFoot, card.weakFootName);
  const weakLevel = Math.round(Number(card.weakFoot ?? 0));

  return (
    <View style={styles.section}>
      <Txt variant="h2" accessibilityRole="header">
        Hồ sơ
      </Txt>
      <View>
        {foot || weak ? (
          <FactRow label="Chân thuận">
            <Txt variant="bodyStrong">{foot ?? '—'}</Txt>
          </FactRow>
        ) : null}
        {weak ? (
          <FactRow label="Chân không thuận">
            <View
              accessible
              accessibilityLabel={`${weak}, mức ${weakLevel} trên 5`}
              style={styles.factValue}
            >
              <Txt variant="bodyStrong">{weak}</Txt>
              <View style={styles.pips}>
                {[1, 2, 3, 4, 5].map((pip) => (
                  <View key={pip} style={[styles.pip, pip <= weakLevel ? styles.pipOn : null]} />
                ))}
              </View>
            </View>
          </FactRow>
        ) : null}
        <FactRow label="Câu lạc bộ">
          <GameImage
            source={resolveClubImage({ slug: card.clubSlug, imgUrl: card.clubImage, name: card.baseClub })}
            fallback={DEFAULT_CLUB_SOURCE}
            size={22}
          />
          <Txt variant="bodyStrong" numberOfLines={1} style={styles.factText}>
            {card.baseClub || 'Chưa rõ CLB'}
          </Txt>
        </FactRow>
        <FactRow label="Quốc gia">
          <GameImage
            source={resolveCountryImage(card.country)}
            fallback={DEFAULT_COUNTRY_SOURCE}
            size={16}
            width={24}
          />
          <Txt variant="bodyStrong" numberOfLines={1} style={styles.factText}>
            {card.country?.name || 'Chưa rõ quốc gia'}
          </Txt>
        </FactRow>
      </View>
    </View>
  );
}

function Profile({ card, cards }: { card: UserPlayerCard; cards: UserPlayerCard[] }) {
  const { data: shop } = useShop();
  const [numberOpen, setNumberOpen] = useState(false);
  const [numberMessage, setNumberMessage] = useState('');
  const [trainingOpen, setTrainingOpen] = useState(false);
  const [allocateOpen, setAllocateOpen] = useState(false);
  const [allocateRound, setAllocateRound] = useState(0);
  const [allocateMessage, setAllocateMessage] = useState('');
  const radar = useMemo(() => radarOf(card), [card]);

  const atMax = Number(card.level ?? 1) >= MAX_PLAYER_LEVEL;
  const ownedCards = (shop?.items ?? [])
    .filter((item) => item.type === 'training_card')
    .reduce((sum, item) => sum + item.owned, 0);
  const trainingStatus = atMax
    ? `Đã đạt cấp ${MAX_PLAYER_LEVEL}`
    : !shop
      ? 'Đang xem kho thẻ…'
      : ownedCards > 0
        ? `Có ${ownedCards} thẻ`
        : 'Chưa có thẻ';
  const freePoints = Number(card.currentPoints ?? 0);

  return (
    <>
      <Identity card={card} />

      <View style={styles.actions}>
        <ActionRow
          title="Thẻ huấn luyện"
          detail="Dùng thẻ để cộng EXP và lên cấp"
          status={trainingStatus}
          onPress={() => setTrainingOpen(true)}
        />
        {/* logic.md 6.6 UI3: the number on his shirt. */}
        <ActionRow
          below
          title="Số áo"
          detail="Chọn số từ 1 đến 99 cho cầu thủ này"
          status={card.shirtNumber ? `Số ${card.shirtNumber}` : 'Chưa có số'}
          onPress={() => {
            setNumberMessage('');
            setNumberOpen(true);
          }}
        />
        {numberMessage ? (
          <View style={styles.actionNote}>
            <Notice tone="ok">{numberMessage}</Notice>
          </View>
        ) : null}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <Txt variant="h2" accessibilityRole="header" style={styles.sectionTitle}>
            Chỉ số
          </Txt>
          <Button
            label={freePoints > 0 ? `Cộng ${freePoints} điểm` : 'Cộng điểm'}
            variant={freePoints > 0 ? 'primary' : 'quiet'}
            accessibilityLabel="Mở bảng cộng điểm chỉ số"
            onPress={() => {
              setAllocateMessage('');
              setAllocateRound((round) => round + 1);
              setAllocateOpen(true);
            }}
          />
        </View>
        {allocateMessage ? <Notice tone="ok">{allocateMessage}</Notice> : null}
        <PlayerRadar axes={radar} />
        <StatGroups card={card} />
      </View>

      <Skills skills={card.skills ?? []} />

      <View style={styles.section}>
        <Txt variant="h2" accessibilityRole="header">
          Style cầu thủ
        </Txt>
        {/* logic.md 5.10 ST8: style, what it does and where it works. */}
        <PlayerStyleDetail style={card.playStyle} position={storedPosition(card)} />
      </View>

      <Facts card={card} />

      <Sheet
        visible={trainingOpen}
        onClose={() => setTrainingOpen(false)}
        title="Tăng cấp cầu thủ"
        hint={`Mỗi thẻ cộng EXP cho ${card.name}. Cấp cao nhất là ${MAX_PLAYER_LEVEL}.`}
      >
        <LevelBar card={card} />
        <TrainingCardPanel card={card} onOpenShop={() => setTrainingOpen(false)} />
      </Sheet>

      <ShirtNumberSheet
        card={card}
        cards={cards}
        visible={numberOpen}
        onClose={() => setNumberOpen(false)}
        onChanged={setNumberMessage}
      />

      <AllocateSheet
        key={allocateRound}
        card={card}
        visible={allocateOpen}
        onClose={() => setAllocateOpen(false)}
        onApplied={setAllocateMessage}
      />
    </>
  );
}

/** One player card: identity, level, stats, skills, style and where he comes from. */
export function PlayerDetailScreen({ userPlayerId }: { userPlayerId: string }) {
  const router = useRouter();
  const { data: cards = [], isLoading, error, refetch, isRefetching } = usePlayerCards();
  const card = useMemo(
    () => cards.find((item) => String(item.userPlayerId) === String(userPlayerId)),
    [cards, userPlayerId],
  );

  return (
    <Screen
      bleed
      header={<ScreenHeader title={card?.name ?? 'Hồ sơ cầu thủ'} tutBack="player-detail-close" />}
    >
      <DetailMark />
      {card ? (
        <Profile card={card} cards={cards} />
      ) : (
        <View style={styles.state}>
          {isLoading ? (
            <Loading label="Đang tải thông tin cầu thủ…" />
          ) : error ? (
            <EmptyState
              title="Chưa tải được cầu thủ"
              hint={`${error.message} Kiểm tra mạng rồi tải lại.`}
              actionLabel={isRefetching ? 'Đang tải lại…' : 'Tải lại'}
              onAction={() => void refetch()}
            />
          ) : (
            <EmptyState
              title="Không tìm thấy cầu thủ này"
              hint="Cầu thủ có thể không còn trong đội. Mở danh sách cầu thủ để chọn người khác."
              actionLabel="Mở danh sách cầu thủ"
              onAction={() => router.dismissTo('/players')}
            />
          )}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  state: { paddingHorizontal: space.xl, paddingTop: space.xl },
  hero: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
    paddingHorizontal: space.xl,
    paddingTop: space.lg,
    paddingBottom: 28 + space.md,
  },
  heroText: { flex: 1, gap: 2 },
  heroFigures: { flexDirection: 'row', alignItems: 'baseline', gap: space.md },
  portrait: { borderRadius: radius.sm, backgroundColor: color.ink },
  level: { paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.lg, gap: space.md },
  actions: { paddingHorizontal: space.xl },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 64,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: color.line,
  },
  actionBelow: { borderTopWidth: 0 },
  actionNote: { paddingTop: space.md },
  actionText: { flex: 1, gap: 1 },
  pressed: { backgroundColor: color.mist },
  section: { paddingHorizontal: space.xl, paddingTop: space.xxl, gap: space.md },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  sectionTitle: { flex: 1 },
  groups: { gap: space.lg },
  groupTitle: { paddingBottom: space.xs },
  stat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 36,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  statLabel: { width: '42%' },
  statBar: { flex: 1 },
  statValue: { width: 32, textAlign: 'right' },
  statGrowth: { width: 30 },
  skill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  skillText: { flex: 1, gap: 2 },
  fact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 48,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  factLabel: { width: 124 },
  factValue: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  factText: { flexShrink: 1 },
  pips: { flexDirection: 'row', gap: 3 },
  pip: { width: 8, height: 8, backgroundColor: color.line },
  pipOn: { backgroundColor: color.ink },
});
