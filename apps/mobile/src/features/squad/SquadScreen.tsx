/**
 * The squad tab: the lineup board ("Đội hình") and the team's tactics
 * ("Chiến thuật"), saved together. Mobile shape of the web's LineupPopup
 * (pages/ClubPage.tsx).
 */
import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { InstructionSheet } from '@/components/instructions/InstructionSheet';
import { LineupPitch, type PitchToken } from '@/components/LineupPitch';
import { TacticsControls } from '@/components/TacticsControls';
import { useTeam } from '@/hooks/useTeam';
import { useT } from '@/i18n';
import {
  checkInstructionChange,
  describeInstructionIssue,
  instructionMarksOf,
  type PlayerInstructions,
} from '@/lib/playerInstructions';
import { isDayOnePlayer } from '@/lib/squadIdentity';
import { color, DOCK_HEIGHT, MAX_WIDTH, space } from '@/theme';
import { Tut, useTutMark } from '@/tutorial/targets';
import { useTutorialActive } from '@/tutorial/tutorialContext';
import {
  Button,
  Confirm,
  EmptyState,
  hapticSuccess,
  hapticTap,
  hapticWarning,
  IconButton,
  Loading,
  Notice,
  Screen,
  Segmented,
  Txt,
} from '@/ui';
import { FormationSheet } from './FormationSheet';
import { shortName } from './lineupRules';
import { RosterList } from './RosterList';
import { SlotBar } from './SlotBar';
import { SlotSheet } from './SlotSheet';
import { useLineupEditor } from './useLineupEditor';

type SquadView = 'lineup' | 'tactics';

/** Heights of the fixed parts, to size the pitch so the list starts on screen. */
const HEADER_HEIGHT = 56;
const FOOTER_HEIGHT = 68;
/** The slot bar, the list heading and the first player row. */
const LIST_PEEK = 172;
/** Below this width the footer has no room for three worded buttons. */
const NARROW_WIDTH = 360;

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

  const views = useMemo<{ value: SquadView; label: string }[]>(
    () => [
      { value: 'lineup', label: t('squad.tabLineup') },
      { value: 'tactics', label: t('squad.tabTactics') },
    ],
    [t],
  );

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

  const columnWidth = Math.min(screen.width, MAX_WIDTH);
  const viewport =
    screen.height - insets.top - insets.bottom - DOCK_HEIGHT - HEADER_HEIGHT - FOOTER_HEIGHT;
  const pitchHeight = Math.round(
    Math.min(columnWidth * 1.22, Math.max(columnWidth * 0.96, viewport - LIST_PEEK)),
  );

  const selectedSlotId = editor.selectedSlot.slotId;
  const instructions = editor.instructions;
  const tokens = useMemo<PitchToken[]>(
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
          name: card ? shortName(card.name) : null,
          // logic.md 6.6 UI6: his number on the disc, the dash while he has none.
          number: card ? (card.shirtNumber ?? null) : undefined,
          marks,
          tut: tut.length ? tut : undefined,
          accessibilityLabel: marks ? t('instructions.tokenA11y', { label: spoken, count: marks.count }) : spoken,
        };
      }),
    [editor.startingLineup, instructions, selectedSlotId, t],
  );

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

  const header = (
    <View style={styles.header}>
      <View>
        <Segmented options={views} value={view} onChange={setView} />
        {/* logic.md 1.9 TU2: the tour points at the way into the tactics settings. */}
        <Tut id="lineup-tactics" style={styles.tacticsTarget}>
          {null}
        </Tut>
      </View>
    </View>
  );

  if (editor.loadError || editor.isLoading || editor.cards.length === 0) {
    return (
      <Screen dock scroll={false} header={header}>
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
  const footer = (
    <View style={styles.footer}>
      {editor.message.text ? (
        <Notice tone={editor.message.tone === 'error' ? 'error' : 'ok'}>{editor.message.text}</Notice>
      ) : short ? (
        <Txt variant="small" tone="ash" accessibilityLiveRegion="polite">
          {t('squad.startersShort', { count: editor.starterCount })}
        </Txt>
      ) : view === 'tactics' && editor.dirty ? (
        <Txt variant="small" tone="cyanInk">
          {t('squad.unsavedChanges')}
        </Txt>
      ) : null}
      <View style={styles.actions}>
        <Button
          label={editor.formation}
          variant="quiet"
          accessibilityLabel={t('squad.changeFormationA11y', { formation: editor.formation })}
          disabled={editor.isSaving}
          onPress={() => setFormationOpen(true)}
        />
        {view !== 'lineup' ? null : columnWidth < NARROW_WIDTH ? (
          <IconButton
            icon="auto-fix"
            label={t('squad.autoPick')}
            size={22}
            disabled={editor.isSaving}
            onPress={askAutoFill}
            style={styles.square}
          />
        ) : (
          <Button
            label={t('squad.autoPickShort')}
            variant="quiet"
            accessibilityLabel={t('squad.autoPick')}
            disabled={editor.isSaving}
            onPress={askAutoFill}
          />
        )}
        <Tut id="lineup-save" style={styles.save}>
          <Button
            label={view === 'tactics' ? t('squad.saveTactics') : t('squad.saveLineup')}
            variant={editor.dirty ? 'primary' : 'quiet'}
            icon={editor.dirty || short ? undefined : 'check'}
            full
            loading={editor.isSaving}
            disabled={short}
            onPress={() => void save()}
          />
        </Tut>
      </View>
    </View>
  );

  return (
    <Screen dock bleed scroll={false} header={header} footer={footer}>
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
          <LineupPitch
            tokens={tokens}
            height={pitchHeight}
            selectedSlotId={selectedSlotId}
            movingSlotId={movingSlotId}
            onPressToken={handlePressToken}
            onMoveStart={handleMoveStart}
            onMove={handleMove}
            onMoveEnd={handleMoveEnd}
          >
            <View style={styles.plate}>
              <Txt variant="figureSm" tone="white">
                {t('squad.startersCount', { count: editor.starterCount })}
              </Txt>
              {editor.dirty ? (
                // On the dark plate over the grass: the shirt cyan reads, cyanInk would not.
                <Txt variant="micro" tone="cyan">
                  {t('squad.unsaved')}
                </Txt>
              ) : null}
            </View>
            <Txt variant="micro" tone="white" numberOfLines={1} style={styles.dragHint}>
              {t('squad.dragHint')}
            </Txt>
          </LineupPitch>

          <SlotBar
            slot={editor.selectedSlot}
            card={editor.selectedCard}
            onOpenOptions={() => setSlotOpen(true)}
            onOpenDetail={openDetail}
          />

          <View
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
  header: { paddingHorizontal: space.xl, paddingTop: space.sm, paddingBottom: space.sm },
  tacticsTarget: { position: 'absolute', top: 0, bottom: 0, right: 0, width: '50%', pointerEvents: 'none' },
  footer: { gap: space.sm },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  save: { flex: 1 },
  square: { backgroundColor: color.fog },
  tactics: { paddingHorizontal: space.xl, paddingTop: space.lg, paddingBottom: space.xxl },
  plate: {
    position: 'absolute',
    left: space.sm,
    top: space.sm,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    backgroundColor: color.scrim,
    pointerEvents: 'none',
  },
  dragHint: {
    position: 'absolute',
    right: space.sm,
    top: space.sm,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    backgroundColor: color.scrim,
    textAlign: 'right',
    pointerEvents: 'none',
  },
});
