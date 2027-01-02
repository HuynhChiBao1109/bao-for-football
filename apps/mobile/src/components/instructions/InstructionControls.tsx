/**
 * logic.md 7.8 IU1 / IU2 / IU5: one player's instructions. Only the groups of
 * his lineup slot's position (PI7), each a three-step control: the left
 * choice, the default, the right choice, with what the chosen one does and
 * what it costs underneath. A man-marking order asks for its target in place.
 *
 * It has no scroll view and keeps nothing: the lineup screen and the live
 * match put it in a <Sheet> and decide what a change means there.
 */
import { Fragment, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useT, type TKey } from '@/i18n';
import { displayPosition } from '@/lib/formations';
import {
  countInstructions,
  flankOfPosition,
  getInactiveInstructions,
  getInstructionGroupsForPosition,
  getInstructionOption,
  MARK_TARGET_POSITIONS,
  markTargetKey,
  markTargetPositionsOnFlank,
  withInstruction,
  type MarkTarget,
  type PlayerInstructionGroupInfo,
  type PlayerInstructionGroupKey,
  type PlayerInstructions,
} from '@/lib/playerInstructions';
import { color, radius, space } from '@/theme';
import { Button, hapticTap, hapticWarning, Icon, Notice, Txt } from '@/ui';
import { InstructionMark, type InstructionMarkKind } from './InstructionMark';

/** An opponent on the pitch a man-marking order can point at (in a match). */
export type MarkOpponent = {
  /** The id the match knows him by. */
  id: number;
  position: string;
  name: string;
  /** What the order stores for him. */
  target: MarkTarget;
};

type InstructionControlsProps = {
  /** His lineup slot's position: it decides the groups. */
  position: string;
  value: PlayerInstructions | null;
  onChange: (next: PlayerInstructions | null) => void;
  /** PI10: asked before a change is made. A sentence refuses it and is shown right under what was tapped. */
  check?: (next: PlayerInstructions | null) => string | null;
  /** In a match: the opponents to choose a target from. Without it: their star or one of their positions. */
  opponents?: readonly MarkOpponent[];
  /** In a match: the opponent the stored target was turned into (MM1). */
  resolvedTargetId?: number | null;
  /** One line under the opening note. */
  note?: string;
  /** Explains the marks of the lineup pitch (IU3). */
  legend?: boolean;
  disabled?: boolean;
};

const SECTIONS: { title: TKey; groups: readonly PlayerInstructionGroupKey[] }[] = [
  { title: 'instructions.section.defending', groups: ['defensiveSupport', 'marking', 'pressing', 'tackling'] },
  { title: 'instructions.section.movement', groups: ['forwardRuns', 'boxRuns', 'runType', 'width'] },
  { title: 'instructions.section.onBall', groups: ['shooting', 'dribbling', 'passing', 'crossing'] },
];

/** PI10: a change that was refused, said next to what was tapped. */
type Refused = {
  group: PlayerInstructionGroupKey;
  text: string;
  /** The target of the picker that was tapped (`markTargetKey`); null when a step was. */
  targetKey: string | null;
  /** Counts the refusals: the same sentence is a new message, read out again. */
  turn: number;
};

/** A refused target, for the picker: shown under the row of the target that was tapped. */
export type MarkTargetRefusal = Pick<Refused, 'text' | 'turn'> & { targetKey: string };

const LEGEND: { kind: InstructionMarkKind; label: TKey }[] = [
  { kind: 'man', label: 'instructions.legendMan' },
  { kind: 'forward', label: 'instructions.legendForward' },
  { kind: 'other', label: 'instructions.legendOther' },
];

export function InstructionControls({
  position,
  value,
  onChange,
  check,
  opponents,
  resolvedTargetId,
  note,
  legend = false,
  disabled = false,
}: InstructionControlsProps) {
  const t = useT();
  /** "Man-mark" was tapped and waits for its target: nothing is stored yet. */
  const [pickingTarget, setPickingTarget] = useState(false);
  const [refusal, setRefusal] = useState<Refused | null>(null);

  const available = getInstructionGroupsForPosition(position);
  const inactive = getInactiveInstructions(value, position);
  const shownPosition = displayPosition(position);

  function apply(group: PlayerInstructionGroupKey, choice: string | null, target?: MarkTarget) {
    const next = withInstruction(value, group, choice, target);
    const refused = check?.(next) ?? null;
    if (refused) {
      hapticWarning();
      setRefusal((last) => ({
        group,
        text: refused,
        targetKey: target ? markTargetKey(target) : null,
        turn: (last?.turn ?? 0) + 1,
      }));
      return;
    }
    hapticTap();
    setRefusal(null);
    if (group === 'marking') setPickingTarget(false);
    onChange(next);
  }

  function choose(group: PlayerInstructionGroupKey, choice: string | null) {
    if (group === 'marking' && choice === 'man') {
      // IU2: the order is made once it has a target.
      hapticTap();
      setRefusal(null);
      setPickingTarget(true);
      return;
    }
    apply(group, choice);
  }

  function clearAll() {
    hapticTap();
    setRefusal(null);
    setPickingTarget(false);
    onChange(null);
  }

  return (
    <View style={[styles.root, disabled ? styles.disabled : null]}>
      <View style={styles.notes}>
        <Txt variant="small" tone="ash">
          {t('instructions.defaultNote')}
        </Txt>
        {note ? (
          <Txt variant="small" tone="ash">
            {note}
          </Txt>
        ) : null}
      </View>

      {SECTIONS.map((section) => {
        const groups = available.filter((group) => section.groups.includes(group.key));
        if (!groups.length) return null;
        return (
          <View key={section.title} style={styles.section}>
            <Txt variant="h3" accessibilityRole="header">
              {t(section.title)}
            </Txt>
            {groups.map((group) => {
              const waiting = group.key === 'marking' && pickingTarget;
              const stored = getInstructionOption(group, value?.[group.key])?.value ?? null;
              const chosen = waiting ? 'man' : stored;
              const option = getInstructionOption(group, chosen);
              // PI10: a refusal is said next to what was tapped. A step: right under the steps.
              // A target of the picker: under its row, by the picker itself.
              const refused = refusal?.group === group.key ? refusal : null;
              const refusedTarget: MarkTargetRefusal | null =
                refused?.targetKey && group.key === 'marking' && chosen === 'man'
                  ? { text: refused.text, turn: refused.turn, targetKey: refused.targetKey }
                  : null;
              return (
                <View key={group.key} style={styles.group}>
                  <Txt variant="smallStrong" tone="ash">
                    {group.label}
                  </Txt>
                  <Steps group={group} chosen={chosen} disabled={disabled} onChoose={(choice) => choose(group.key, choice)} />
                  {refused && !refusedTarget ? <Refusal key={refused.turn} text={refused.text} /> : null}
                  {option ? (
                    <View style={styles.lines}>
                      <Txt variant="small">
                        <Txt variant="smallStrong">{t('instructions.effectLabel')}</Txt> {option.effect}
                      </Txt>
                      <Txt variant="small" tone="ash">
                        <Txt variant="smallStrong" tone="ash">
                          {t('instructions.costLabel')}
                        </Txt>{' '}
                        {option.cost}
                      </Txt>
                    </View>
                  ) : null}
                  {group.key === 'marking' && chosen === 'man' ? (
                    <MarkTargetPicker
                      position={position}
                      current={waiting ? null : (value?.markTarget ?? null)}
                      opponents={opponents}
                      resolvedTargetId={waiting ? null : resolvedTargetId}
                      disabled={disabled}
                      refusal={refusedTarget}
                      onPick={(target) => apply('marking', 'man', target)}
                    />
                  ) : null}
                </View>
              );
            })}
          </View>
        );
      })}

      {inactive.length ? (
        <View style={styles.section}>
          <Txt variant="h3" tone="ash" accessibilityRole="header">
            {t('instructions.inactiveTitle', { position: shownPosition })}
          </Txt>
          <View style={styles.inactive}>
            {inactive.map(({ group, option }) => (
              <View key={group.key} style={styles.inactiveRow}>
                <Txt variant="small" tone="ash" style={styles.inactiveGroup}>
                  {group.label}
                </Txt>
                <Txt variant="smallStrong" tone="ash" style={styles.inactiveChoice}>
                  {option.label}
                </Txt>
              </View>
            ))}
          </View>
          <Txt variant="small" tone="ash">
            {t('instructions.inactiveNote')}
          </Txt>
        </View>
      ) : null}

      {countInstructions(value) > 0 ? (
        <Button label={t('instructions.clearAll')} variant="quiet" disabled={disabled} onPress={clearAll} />
      ) : null}

      {legend ? (
        <View style={styles.section}>
          <Txt variant="smallStrong" tone="ash">
            {t('instructions.legendTitle')}
          </Txt>
          {LEGEND.map((entry) => (
            <View key={entry.kind} style={styles.legendRow}>
              <View style={styles.legendBand}>
                <InstructionMark kind={entry.kind} size={10} />
              </View>
              <Txt variant="small">{t(entry.label)}</Txt>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/**
 * PI10: why a change was refused. It stands right under what was tapped and is read out
 * as an alert (<Notice>). Where the sheet has to move to show all of it, it moves.
 */
function Refusal({ text }: { text: string }) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    // The web build: the element scrolls just far enough to be whole. A native view has no such method.
    const node = ref.current as unknown as { scrollIntoView?: (options: { block: 'nearest' }) => void } | null;
    node?.scrollIntoView?.({ block: 'nearest' });
  }, []);
  return (
    <View ref={ref}>
      <Notice tone="error">{text}</Notice>
    </View>
  );
}

/** The left choice, the default, the right choice. */
function Steps({
  group,
  chosen,
  disabled,
  onChoose,
}: {
  group: PlayerInstructionGroupInfo;
  chosen: string | null;
  disabled: boolean;
  onChoose: (choice: string | null) => void;
}) {
  const t = useT();
  const steps: { value: string | null; label: string }[] = [
    { value: group.options[0].value, label: group.options[0].label },
    { value: null, label: t('instructions.default') },
    { value: group.options[1].value, label: group.options[1].label },
  ];
  return (
    <View role="radiogroup" accessibilityRole="radiogroup" accessibilityLabel={group.label} style={styles.steps}>
      {steps.map((step) => {
        const active = step.value === chosen;
        return (
          <Pressable
            key={step.value ?? 'default'}
            role="radio"
            accessibilityRole="radio"
            accessibilityState={{ checked: active, disabled }}
            aria-checked={active}
            aria-disabled={disabled}
            accessibilityLabel={step.label}
            disabled={disabled}
            onPress={() => {
              if (!active) onChoose(step.value);
            }}
            style={({ pressed }) => [
              styles.step,
              active ? (step.value === null ? styles.stepDefault : styles.stepActive) : null,
              pressed && !active ? styles.pressed : null,
            ]}
          >
            <Txt variant="smallStrong" tone={active ? 'ink' : 'ash'} center numberOfLines={3}>
              {step.label}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * IU2: who a man-marking order points at. Before a match: their star, or one
 * of their positions, those of the marker's own flank first. In a match: one
 * of the opponents on the pitch.
 */
export function MarkTargetPicker({
  position,
  current,
  opponents,
  resolvedTargetId,
  disabled,
  refusal,
  onPick,
}: {
  position: string;
  current: MarkTarget | null;
  opponents?: readonly MarkOpponent[];
  resolvedTargetId?: number | null;
  disabled: boolean;
  /** PI10: the pick that was refused. Said under the row that holds the target that was tapped. */
  refusal?: MarkTargetRefusal | null;
  onPick: (target: MarkTarget) => void;
}) {
  const t = useT();
  const currentKey = current ? markTargetKey(current) : null;
  /** The refusal, under the row of targets that holds the one that was tapped. */
  const refusedAmong = (keys: readonly string[]) =>
    refusal && keys.includes(refusal.targetKey) ? <Refusal key={refusal.turn} text={refusal.text} /> : null;

  if (opponents) {
    // In a match the opponents are known by name. A stored "their star" shows as the player it became.
    const named = opponents.some((opponent) => markTargetKey(opponent.target) === currentKey);
    return (
      <View style={styles.target}>
        <Txt variant="smallStrong" tone="ash">
          {t('instructions.targetTitle')}
        </Txt>
        {current ? (
          <Txt variant="small" tone="ash">
            {t('instructions.targetOpponentsNote')}
          </Txt>
        ) : (
          <Txt variant="small" tone="ash" role="status" accessibilityLiveRegion="polite">
            {t('instructions.targetPick')}
          </Txt>
        )}
        <View role="radiogroup" accessibilityRole="radiogroup" accessibilityLabel={t('instructions.targetTitle')}>
          {opponents.map((opponent) => {
            const active = named
              ? markTargetKey(opponent.target) === currentKey
              : current !== null && opponent.id === resolvedTargetId;
            const code = displayPosition(opponent.position);
            return (
              <Fragment key={opponent.id}>
                <Pressable
                  role="radio"
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active, disabled }}
                  aria-checked={active}
                  aria-disabled={disabled}
                  accessibilityLabel={`${code} ${opponent.name}`}
                  disabled={disabled}
                  onPress={() => {
                    if (!active) onPick(opponent.target);
                  }}
                  style={({ pressed }) => [
                    styles.opponent,
                    active ? styles.opponentActive : null,
                    pressed && !active ? styles.pressed : null,
                  ]}
                >
                  <Txt variant="figureSm" tone={active ? 'ink' : 'ash'} style={styles.opponentCode}>
                    {code}
                  </Txt>
                  <Txt variant="body" numberOfLines={1} style={styles.opponentName}>
                    {opponent.name}
                  </Txt>
                  {active ? <Icon name="check" size={20} tone="cyanInk" /> : null}
                </Pressable>
                {refusedAmong([markTargetKey(opponent.target)])}
              </Fragment>
            );
          })}
        </View>
      </View>
    );
  }

  const flank = flankOfPosition(position);
  const same = flank ? markTargetPositionsOnFlank(flank) : [];
  const other = flank ? markTargetPositionsOnFlank(flank === 'left' ? 'right' : 'left') : [];
  const central = MARK_TARGET_POSITIONS.filter((code) => !same.includes(code) && !other.includes(code));
  const chips = (codes: readonly string[]) => (
    <>
      <View style={styles.chips}>
        {codes.map((code) => {
          const target: MarkTarget = { by: 'position', position: code };
          return (
            <Chip
              key={code}
              label={displayPosition(code)}
              accessibilityLabel={t('instructions.target.position', { position: displayPosition(code) })}
              active={markTargetKey(target) === currentKey}
              disabled={disabled}
              figure
              onPress={() => onPick(target)}
            />
          );
        })}
      </View>
      {refusedAmong(codes.map((code) => markTargetKey({ by: 'position', position: code })))}
    </>
  );

  return (
    <View style={styles.target}>
      <Txt variant="smallStrong" tone="ash">
        {t('instructions.targetTitle')}
      </Txt>
      {current ? null : (
        <Txt variant="small" tone="cyanInk" role="status" accessibilityLiveRegion="polite">
          {t('instructions.targetPick')}
        </Txt>
      )}
      <View
        role="radiogroup"
        accessibilityRole="radiogroup"
        accessibilityLabel={t('instructions.targetTitle')}
        style={styles.targetGroups}
      >
        <View style={styles.chips}>
          <Chip
            label={t('instructions.target.star')}
            active={currentKey === 'star'}
            disabled={disabled}
            onPress={() => onPick({ by: 'star' })}
          />
        </View>
        {refusedAmong([markTargetKey({ by: 'star' })])}
        <Txt variant="small" tone="ash">
          {t('instructions.targetStarNote')}
        </Txt>
        <Txt variant="small" tone="ash">
          {t('instructions.targetPositionNote')}
        </Txt>
        {flank ? (
          <>
            <Txt variant="smallStrong" tone="ash">
              {t('instructions.flankSame')}
            </Txt>
            {chips(same)}
            <Txt variant="small" tone="ash">
              {t('instructions.flankNote', { positions: same.map((code) => displayPosition(code)).join(', ') })}
            </Txt>
            <Txt variant="smallStrong" tone="ash">
              {t('instructions.flankElse')}
            </Txt>
            {chips(central)}
            <Txt variant="smallStrong" tone="ash">
              {t('instructions.flankOther')}
            </Txt>
            {chips(other)}
          </>
        ) : (
          chips(central)
        )}
      </View>
    </View>
  );
}

function Chip({
  label,
  accessibilityLabel,
  active,
  disabled,
  figure = false,
  onPress,
}: {
  label: string;
  accessibilityLabel?: string;
  active: boolean;
  disabled: boolean;
  /** A position code, set in the figure face. */
  figure?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      role="radio"
      accessibilityRole="radio"
      accessibilityState={{ checked: active, disabled }}
      aria-checked={active}
      aria-disabled={disabled}
      accessibilityLabel={accessibilityLabel ?? label}
      disabled={disabled}
      onPress={() => {
        if (!active) onPress();
      }}
      style={({ pressed }) => [styles.chip, active ? styles.stepActive : null, pressed && !active ? styles.pressed : null]}
    >
      <Txt variant={figure ? 'figureSm' : 'smallStrong'} tone={active ? 'ink' : 'ash'}>
        {label}
      </Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.lg },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.6 },
  notes: { gap: space.xs },
  section: { gap: space.lg, borderTopWidth: 1, borderTopColor: color.line, paddingTop: space.lg },
  group: { gap: space.sm },
  lines: { gap: 2 },

  steps: { flexDirection: 'row', gap: space.xs },
  // 52 pt: a touch face above the 44 pt floor, with room for a label on three lines.
  step: {
    flex: 1,
    minHeight: 52,
    paddingHorizontal: space.xs,
    paddingVertical: space.xs,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.fog,
    borderRadius: radius.sm,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  stepActive: { backgroundColor: color.blueWash, borderBottomColor: color.cyanInk },
  // The default is a choice too, but not an instruction: it stays grey.
  stepDefault: { borderBottomColor: color.ink },

  target: { gap: space.sm, paddingLeft: space.md, borderLeftWidth: 2, borderLeftColor: color.line },
  targetGroups: { gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    minWidth: 56,
    height: 44,
    paddingHorizontal: space.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.fog,
    borderRadius: radius.sm,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  opponent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 44,
    paddingHorizontal: space.sm,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  opponentActive: { backgroundColor: color.blueWash },
  opponentCode: { width: 44 },
  opponentName: { flex: 1 },

  inactive: { opacity: 0.6 },
  inactiveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 36,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  inactiveGroup: { flex: 1 },
  inactiveChoice: { flex: 1, textAlign: 'right' },

  legendRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  legendBand: {
    width: 24,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.deep,
    borderRadius: radius.sm,
  },
});
