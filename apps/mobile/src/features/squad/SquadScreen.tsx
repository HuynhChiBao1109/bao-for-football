/**
 * The squad tab: the lineup board ("Đội hình") and the team's tactics
 * ("Chiến thuật"), saved together. Mobile shape of the web's LineupPopup
 * (pages/ClubPage.tsx).
 */
import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { InstructionSheet } from '@/components/instructions/InstructionSheet';
import { PLATE_HEADER_HEIGHT, PlateHeader } from '@/components/PlateHeader';
import { StadiumNight } from '@/components/StadiumNight';
import { TacticsControls } from '@/components/TacticsControls';
import { useTeam } from '@/hooks/useTeam';
import { useT } from '@/i18n';
import {
  checkInstructionChange,
  describeInstructionIssue,
  instructionMarksOf,
  type PlayerInstructions,
} from '@/lib/playerInstructions';
import { playerOverall } from '@/lib/lineupRating';
import { isDayOnePlayer } from '@/lib/squadIdentity';
import { color, DOCK_HEIGHT, MAX_WIDTH, radius, space } from '@/theme';
import { Tut, useTutMark } from '@/tutorial/targets';
import { useTutorialActive } from '@/tutorial/tutorialContext';
import {
  Button,
  Confirm,
  EmptyState,
  hapticSuccess,
  hapticTap,
  hapticWarning,
  Icon,
  Loading,
  Notice,
  Screen,
  Slab,
  Txt,
  useCountUp,
  type IconName,
} from '@/ui';
import { BenchStrip } from './BenchStrip';
import { FormationSheet } from './FormationSheet';
import { LineupBoard, type BoardToken } from './LineupBoard';
import { positionFit, shortName } from './lineupRules';
import { RosterList } from './RosterList';
import { SlotBar } from './SlotBar';
import { SlotSheet } from './SlotSheet';
import { useLineupEditor } from './useLineupEditor';

type SquadView = 'lineup' | 'tactics';

/** Heights of the fixed parts, to size the board so the bench starts on screen. */
const PLATES_HEIGHT = 50;
/** The slot bar, the title of the bench and most of its cards. */
const BENCH_PEEK = 176;

/** A button that lies on the pitch. */
function BoardButton({ icon, label, a11y, disabled, onPress }: {
  icon: IconName;
  label: string;
  a11y?: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={() => {
        hapticTap();
        onPress();
      }}
      style={({ pressed }) => [styles.boardButton, pressed ? styles.boardButtonPressed : null]}
    >
      <Icon name={icon} size={20} tone="white" />
      <Txt variant="smallStrong" tone="white">
        {label}
      </Txt>
    </Pressable>
  );
}

/** The mean overall of the eleven, as the hub and the leaderboard count it (logic.md 1.10), and how it moved since the last save. */
function PowerPlate({ value, saved }: { value: number | null; saved: number | null }) {
  const t = useT();
  const counted = useCountUp(value ?? 0, { fromZero: true });
  const change = value !== null && saved !== null ? Math.round((value - saved) * 10) / 10 : 0;
  return (
    <View
      accessible
      accessibilityLabel={`${t('hub.teamPower')}: ${value === null ? t('squad.powerUnknown') : value.toFixed(1)}`}
    >
      <Slab shape="leanLeft" fill={color.panel} stroke={color.line} style={styles.power}>
        <Icon name="sword-cross" size={28} tone="white" />
        <View>
          <Txt variant="micro" tone="cyanInk">
            {t('hub.teamPower')}
          </Txt>
          <View style={styles.powerLine}>
            <Txt variant="h3" tone="goldInk" style={styles.powerValue}>
              {value === null ? '—' : counted.toFixed(1)}
            </Txt>
            {change !== 0 ? (
              <Icon name={change > 0 ? 'triangle' : 'triangle-down'} size={13} tone={change > 0 ? 'ok' : 'danger'} />
            ) : null}
          </View>
        </View>
      </Slab>
    </View>
  );
}

/** logic.md 1.9 TU2: facts the guided tour reads while this tab is in front. */
function SquadTutMarks({ stSelected, dayOneInXi }: { stSelected: boolean; dayOneInXi: boolean }) {
  useTutMark(['lineup-popup', 'club-modal']);
  useTutMark('lineup-st-selected', stSelected);
  useTutMark('lineup-day-one-in-xi', dayOneInXi);
  return null;
}

export function SquadScreen() {
  const t = useT();
  const router = useRouter();
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  const team = useTeam();
  const editor = useLineupEditor(team.tacticsTeamId);
  const tutorialActive = useTutorialActive();

  const [view, setView] = useState<SquadView>('lineup');
  const [movingSlotId, setMovingSlotId] = useState<string | null>(null);
  const [formationOpen, setFormationOpen] = useState(false);
  const [slotOpen, setSlotOpen] = useState(false);
  const [instructionsOpen, setInstructionsOpen] = useState(false);
  const [confirmAutoFill, setConfirmAutoFill] = useState(false);

  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollState = useRef({ offset: 0, viewport: 0, listY: 0, dayOneY: -1, dayOneHeight: 0 }).current;
  const editorRef = useRef(editor);
  editorRef.current = editor;

  // New signings and level-ups happen elsewhere: refresh the cards when coming back.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void queryClient.invalidateQueries({ queryKey: ['playerCards'] });
    }, [queryClient]),
  );

  // "Ra sân" on the players screen: the man himself when he starts, else the slot that suits him best.
  const { player: deployId } = useLocalSearchParams<{ player?: string }>();
  useEffect(() => {
    if (!deployId || editor.isLoading || !editor.cards.length) return;
    router.setParams({ player: undefined });
    setView('lineup');
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    if (editorRef.current.deployPlayer(Number(deployId))) hapticTap();
    else hapticWarning();
  }, [deployId, editor.cards.length, editor.isLoading, router]);

  const columnWidth = Math.min(screen.width, MAX_WIDTH);
  const room = screen.height - insets.top - insets.bottom - DOCK_HEIGHT - PLATE_HEADER_HEIGHT - PLATES_HEIGHT - BENCH_PEEK;
  const boardHeight = Math.round(Math.min(columnWidth * 1.3, Math.max(columnWidth * 1.18, room)));

  const selectedSlotId = editor.selectedSlot.slotId;
  const instructions = editor.instructions;
  const tokens = useMemo<BoardToken[]>(
    () =>
      editor.startingLineup.map(({ slot, card }) => {
        const tut: string[] = [];
        if (slot.slotId === 'st') tut.push('lineup-slot-st');
        // Hao Steven's "Chi tiết" is in the slot bar once his slot is selected; until then his token stands in.
        if (card && isDayOnePlayer(card) && slot.slotId !== selectedSlotId) tut.push('lineup-day-one-detail');
        // logic.md 7.8 IU3 / PI7: the marks follow the slot he stands in now.
        const marks = card ? instructionMarksOf(instructions[String(card.userPlayerId)], slot.role) : null;
        const spoken = !card
          ? t('squad.slotEmptyA11y', { position: slot.label })
          : card.shirtNumber
            ? t('squad.slotNumberedA11y', { position: slot.label, name: card.name, number: card.shirtNumber })
            : t('squad.slotA11y', { position: slot.label, name: card.name });
        return {
          slotId: slot.slotId,
          label: slot.label,
          x: slot.x,
          y: slot.y,
          card,
          name: card ? shortName(card.name) : t('squad.empty'),
          fit: card ? positionFit(card, slot.role) : 0,
          marks,
          tut: tut.length ? tut : undefined,
          accessibilityLabel: marks ? t('instructions.tokenA11y', { label: spoken, count: marks.count }) : spoken,
        };
      }),
    [editor.startingLineup, instructions, selectedSlotId, t],
  );

  const starters = useMemo(() => tokens.filter((token) => token.card), [tokens]);
  const harmony = starters.length
    ? Math.round((starters.reduce((sum, token) => sum + Math.min(1, token.fit), 0) / starters.length) * 100)
    : null;
  const power =
    starters.length === 11
      ? Math.round((starters.reduce((sum, token) => sum + (token.card ? playerOverall(token.card) : 0), 0) / 11) * 10) / 10
      : null;
  // What the eleven was worth when it was last saved: the plate says which way a change goes.
  const savedPower = useRef<number | null>(null);
  if (!editor.dirty) savedPower.current = power;

  const selectedCard = editor.selectedCard;
  const selectedInstructions = selectedCard ? (instructions[String(selectedCard.userPlayerId)] ?? null) : null;

  /** logic.md 7.8 PI10: said in the sheet before the save would be refused for it. */
  function checkInstructions(next: PlayerInstructions | null) {
    if (!selectedCard) return null;
    const starters = editor.startingLineup.flatMap(({ card }) => (card ? [card.userPlayerId] : []));
    const issue = checkInstructionChange(instructions, selectedCard.userPlayerId, next, starters);
    return issue ? describeInstructionIssue(issue) : null;
  }

  const handlePressToken = useCallback((slotId: string) => editorRef.current.selectSlot(slotId), []);
  const handleMoveStart = useCallback((slotId: string) => {
    editorRef.current.selectSlot(slotId);
    setMovingSlotId(slotId);
  }, []);
  const handleMove = useCallback(
    (slotId: string, x: number, y: number) => editorRef.current.updateSlotOverride(slotId, { x, y }),
    [],
  );
  const handleMoveEnd = useCallback(() => setMovingSlotId(null), []);

  const openDetail = useCallback(
    (userPlayerId: number) => {
      setSlotOpen(false);
      router.push({ pathname: '/player/[id]', params: { id: String(userPlayerId) } });
    },
    [router],
  );

  const pickPlayer = useCallback((userPlayerId: number) => {
    if (editorRef.current.assignPlayer(userPlayerId)) {
      hapticTap();
      // Back to the pitch, where the change shows.
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    } else {
      hapticWarning();
    }
  }, []);

  const moveGroup = useCallback((userPlayerId: number, to: 'bench' | 'youth') => {
    if (editorRef.current.movePlayer(userPlayerId, to)) hapticTap();
    else hapticWarning();
  }, []);

  /** The tour points at Hao Steven's row: bring it on screen when it is below the fold. */
  const showDayOneRow = useCallback(() => {
    if (scrollState.dayOneY < 0 || scrollState.viewport <= 0) return;
    const top = scrollState.listY + scrollState.dayOneY;
    const bottom = top + scrollState.dayOneHeight;
    const hidden = bottom > scrollState.offset + scrollState.viewport || top < scrollState.offset;
    if (!hidden) return;
    // Keep as much of the pitch as the row allows.
    const target = bottom <= scrollState.viewport ? 0 : bottom - scrollState.viewport + space.md;
    scrollRef.current?.scrollTo({ y: target, animated: true });
  }, [scrollState]);

  // The list re-sorts for the newly selected slot: look once it has settled.
  const wantsDayOneRow = tutorialActive && view === 'lineup' && selectedSlotId === 'st' && !editor.dayOneInXi;
  useEffect(() => {
    if (!wantsDayOneRow) return;
    const timer = setTimeout(showDayOneRow, 180);
    return () => clearTimeout(timer);
  }, [showDayOneRow, wantsDayOneRow]);

  const handleDayOneLayout = useCallback(
    (y: number, height: number) => {
      scrollState.dayOneY = y;
      scrollState.dayOneHeight = height;
    },
    [scrollState],
  );

  /** Auto-fill replaces the whole XI: ask first when there is one to lose. */
  function askAutoFill() {
    if (editor.starterCount > 0) setConfirmAutoFill(true);
    else runAutoFill();
  }

  function runAutoFill() {
    setConfirmAutoFill(false);
    editor.autoFill();
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }

  async function save() {
    const saved = await editor.saveLineup(view === 'tactics' ? t('squad.tacticsSaved') : t('squad.lineupSaved'));
    if (saved) hapticSuccess();
    else hapticWarning();
  }

  const header =
    view === 'tactics' ? (
      <PlateHeader title={t('squad.tabTactics')} backLabel={t('squad.backToLineup')} onBack={() => setView('lineup')} />
    ) : (
      <PlateHeader title={t('squad.tabLineup')} />
    );

  if (editor.loadError || editor.isLoading || editor.cards.length === 0) {
    return (
      <Screen dock scroll={false} header={header} backdrop={<StadiumNight />}>
        <SquadTutMarks stSelected={false} dayOneInXi={false} />
        {editor.loadError ? (
          <EmptyState
            title={t('squad.loadFailed')}
            hint={t('common.errorThenReload', { message: editor.loadError.message })}
            actionLabel={t('common.reload')}
            onAction={editor.reload}
          />
        ) : editor.isLoading ? (
          <Loading label={t('squad.loading')} />
        ) : (
          <EmptyState
            title={t('squad.noPlayersTitle')}
            hint={t('squad.noPlayersHint')}
            actionLabel={t('squad.openGacha')}
            onAction={() => router.push({ pathname: '/market', params: { tab: 'gacha' } })}
          />
        )}
      </Screen>
    );
  }

  const short = editor.starterCount < 11;
  // Nothing to save: the bar makes room for the bench. The guided tour may point at the button at any time.
  const showFooter = editor.dirty || short || Boolean(editor.message.text) || view === 'tactics' || tutorialActive;
  const footer = showFooter ? (
    <View style={styles.footer}>
      {editor.message.text ? (
        <Notice tone={editor.message.tone === 'error' ? 'error' : 'ok'}>{editor.message.text}</Notice>
      ) : short ? (
        <Txt variant="small" tone="ash" accessibilityLiveRegion="polite">
          {t('squad.startersShort', { count: editor.starterCount })}
        </Txt>
      ) : editor.dirty ? (
        <Txt variant="small" tone="cyanInk">
          {t('squad.unsavedChanges')}
        </Txt>
      ) : null}
      {/* After a save only the message stays. */}
      {editor.dirty || short || view === 'tactics' || tutorialActive ? (
        <Tut id="lineup-save">
          <Button
            label={view === 'tactics' ? t('squad.saveTactics') : t('squad.saveLineup')}
            variant={editor.dirty ? 'primary' : 'quiet'}
            icon={editor.dirty || short ? undefined : 'check'}
            full
            shine
            loading={editor.isSaving}
            disabled={short}
            onPress={() => void save()}
          />
        </Tut>
      ) : null}
    </View>
  ) : undefined;

  return (
    <Screen dock bleed scroll={false} header={header} footer={footer} backdrop={<StadiumNight />} contentStyle={styles.flush}>
      <SquadTutMarks stSelected={selectedSlotId === 'st'} dayOneInXi={editor.dayOneInXi} />

      {view === 'lineup' ? (
        <ScrollView
          ref={scrollRef}
          style={styles.fill}
          scrollEnabled={!movingSlotId}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={64}
          onScroll={(event) => {
            scrollState.offset = event.nativeEvent.contentOffset.y;
          }}
          onLayout={(event) => {
            scrollState.viewport = event.nativeEvent.layout.height;
          }}
        >
          <View style={styles.plates}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('squad.changeFormationA11y', { formation: editor.formation })}
              disabled={editor.isSaving}
              onPress={() => {
                hapticTap();
                setFormationOpen(true);
              }}
            >
              {({ pressed }) => (
                <Slab shape="leanRight" fill={pressed ? color.blueDown : color.panel} stroke={color.line} style={styles.formation}>
                  <View>
                    <Txt variant="micro" tone="cyanInk">
                      {t('squad.formation')}
                    </Txt>
                    <Txt variant="h3">{editor.formation}</Txt>
                  </View>
                  <Icon name="chevron-down" size={20} tone="ash" />
                </Slab>
              )}
            </Pressable>
            <PowerPlate value={power} saved={savedPower.current} />
          </View>

          <LineupBoard
            tokens={tokens}
            width={columnWidth}
            height={boardHeight}
            selectedSlotId={selectedSlotId}
            movingSlotId={movingSlotId}
            onPressToken={handlePressToken}
            onMoveStart={handleMoveStart}
            onMove={handleMove}
            onMoveEnd={handleMoveEnd}
          >
            <View style={styles.boardLeft}>
              {harmony === null ? null : (
                <Txt variant="micro" tone="white">
                  {t('squad.harmony')} <Txt variant="figureSm" tone={harmony >= 88 ? 'cyanInk' : 'goldInk'}>{harmony}%</Txt>
                </Txt>
              )}
              <BoardButton
                icon="auto-fix"
                label={t('squad.autoPickShort')}
                a11y={t('squad.autoPick')}
                disabled={editor.isSaving}
                onPress={askAutoFill}
              />
            </View>
            {/* logic.md 1.9 TU2: the tour points at the way into the tactics settings. */}
            <Tut id="lineup-tactics" style={styles.boardRight}>
              <BoardButton icon="strategy" label={t('squad.tabTactics')} onPress={() => setView('tactics')} />
            </Tut>
          </LineupBoard>

          <SlotBar
            slot={editor.selectedSlot}
            card={editor.selectedCard}
            onOpenOptions={() => setSlotOpen(true)}
            onOpenDetail={openDetail}
          />

          <View style={styles.below}>
            <BenchStrip
              bench={editor.roster.bench}
              role={editor.selectedSlot.label}
              disabled={editor.isSaving}
              onPick={pickPlayer}
            />
            <Txt variant="small" tone="ash" style={styles.dragHint}>
              {t('squad.dragHint')}
            </Txt>
          </View>

          <View
            style={styles.below}
            onLayout={(event) => {
              scrollState.listY = event.nativeEvent.layout.y;
            }}
          >
            <RosterList
              role={editor.selectedSlot.role}
              bench={editor.roster.bench}
              starters={editor.roster.starters}
              youth={editor.roster.youth}
              total={editor.roster.total}
              disabled={editor.isSaving}
              onPick={pickPlayer}
              onMove={moveGroup}
              onOpenDetail={openDetail}
              onDayOneLayout={handleDayOneLayout}
            />
          </View>
        </ScrollView>
      ) : (
        <ScrollView
          style={styles.fill}
          contentContainerStyle={styles.tactics}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <TacticsControls
            value={{ ...editor.tactics, formation: editor.formation }}
            onChange={editor.setTactics}
            disabled={editor.isSaving}
            compact
          />
        </ScrollView>
      )}

      <FormationSheet
        visible={formationOpen}
        current={editor.formation}
        onClose={() => setFormationOpen(false)}
        onPick={(formation) => {
          editor.changeFormation(formation);
          setFormationOpen(false);
        }}
      />
      <SlotSheet
        visible={slotOpen}
        onClose={() => setSlotOpen(false)}
        slot={editor.selectedSlot}
        card={editor.selectedCard}
        roleOptions={editor.selectedSlotRoleOptions}
        onRole={(role) => editor.updateSlotOverride(selectedSlotId, { role })}
        onPlace={(place) => editor.updateSlotOverride(selectedSlotId, place)}
        onReset={() => editor.resetSlotPlacement(selectedSlotId)}
        onRemove={() => {
          editor.removePlayer(selectedSlotId);
          setSlotOpen(false);
        }}
        onOpenDetail={openDetail}
        instructions={selectedInstructions}
        onOpenInstructions={() => {
          // One sheet at a time: the slot's makes way for the instructions.
          setSlotOpen(false);
          setInstructionsOpen(true);
        }}
      />
      {selectedCard ? (
        <InstructionSheet
          visible={instructionsOpen}
          onClose={() => setInstructionsOpen(false)}
          playerId={selectedCard.userPlayerId}
          name={selectedCard.name}
          position={editor.selectedSlot.role}
          value={selectedInstructions}
          onChange={(next) => editor.setPlayerInstructions(selectedCard.userPlayerId, next)}
          check={checkInstructions}
          note={t('instructions.savedWithLineup')}
          legend
          disabled={editor.isSaving}
          footer={<Button label={t('instructions.done')} variant="dark" full onPress={() => setInstructionsOpen(false)} />}
        />
      ) : null}
      <Confirm
        visible={confirmAutoFill}
        title={t('squad.autoPickConfirmTitle')}
        message={t('squad.autoPickConfirmMessage')}
        confirmLabel={t('squad.autoPick')}
        onConfirm={runAutoFill}
        onCancel={() => setConfirmAutoFill(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flush: { paddingBottom: 0 },
  footer: { gap: space.sm },
  plates: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: PLATES_HEIGHT },
  formation: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: PLATES_HEIGHT, paddingLeft: space.lg, paddingRight: space.xl },
  dragHint: { paddingHorizontal: space.lg, paddingBottom: space.sm },
  power: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: PLATES_HEIGHT, paddingLeft: space.xl, paddingRight: space.lg },
  powerLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  powerValue: { minWidth: 42, fontVariant: ['tabular-nums'] },
  boardLeft: { position: 'absolute', left: space.md, bottom: space.sm, gap: space.xs },
  boardRight: { position: 'absolute', right: space.md, bottom: space.sm },
  boardButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 44,
    paddingHorizontal: space.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: color.cyanDown,
    backgroundColor: color.panel,
  },
  boardButtonPressed: { backgroundColor: color.blueDown },
  // The night sky ends with the pitch: lists lie on solid ground.
  below: { backgroundColor: color.paper },
  tactics: { paddingHorizontal: space.xl, paddingTop: space.lg, paddingBottom: space.xxl, backgroundColor: color.paper },
});
