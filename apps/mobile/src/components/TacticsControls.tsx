/**
 * The team's tactics: the coach's play style, mentality, defence and attack.
 * Same options, ranges and wording as the web's components/TacticsControls.tsx.
 *
 * It has no scroll view and no navigation hooks, so it works inside a screen's
 * scroll view and inside a <Sheet> (the live match uses it there).
 */
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { COACH_PLAY_STYLE_CARDS, MENTALITY_OPTIONS, PLAY_STYLE_OPTIONS } from '@/lib/tactics';
import { color, radius, space } from '@/theme';
import type { CoachPlayStyle, Tactics, TacticsMentality, TacticsPlayStyle } from '@/types';
import { Button, hapticTap, Icon, IconButton, Txt } from '@/ui';

type TacticsControlsProps = {
  value: Tactics;
  onChange: (value: Tactics) => void;
  disabled?: boolean;
  /** Only the chosen play style shows its strengths and weaknesses. */
  compact?: boolean;
};

export function TacticsControls({ value, onChange, disabled = false, compact = false }: TacticsControlsProps) {
  const update = (changes: Partial<Tactics>) => onChange({ ...value, ...changes });

  return (
    <View style={[styles.root, disabled ? styles.disabled : null]}>
      <PlayStylePicker
        value={value.playStyle ?? null}
        disabled={disabled}
        compact={compact}
        onChange={(playStyle) => update({ playStyle })}
      />

      <Section
        title="Nhịp độ / triết lý"
        hint="Điều chỉnh độ mạo hiểm, tốc độ luân chuyển và mức dâng đội hình."
      >
        <ChoiceField
          label="Nhịp độ"
          value={value.mentality}
          options={MENTALITY_OPTIONS}
          disabled={disabled}
          onChange={(mentality: TacticsMentality) => update({ mentality })}
        />
      </Section>

      <Section
        title="Phòng thủ"
        hint="Độ rộng quyết định độ chặt của khối đội hình; độ sâu điều khiển hàng thủ và pressing."
      >
        <LevelField
          label="Rộng"
          value={value.defensiveWidth}
          max={10}
          disabled={disabled}
          onChange={(defensiveWidth) => update({ defensiveWidth })}
        />
        <LevelField
          label="Độ sâu"
          value={value.defensiveDepth}
          max={10}
          disabled={disabled}
          onChange={(defensiveDepth) => update({ defensiveDepth })}
        />
      </Section>

      <Section
        title="Tấn công"
        hint={
          value.playStyle
            ? 'Lối chơi HLV quyết định cách triển khai; các thanh dưới đây tinh chỉnh thêm.'
            : 'Chọn cách triển khai, tạo cơ hội và số lượng cầu thủ tham gia pha bóng.'
        }
      >
        {/* logic.md 7.7 PS3: a coach's style replaces these two choices. */}
        {value.playStyle ? null : (
          <>
            <ChoiceField
              label="Xây dựng lối chơi"
              value={value.buildUpPlay}
              options={PLAY_STYLE_OPTIONS}
              disabled={disabled}
              onChange={(buildUpPlay: TacticsPlayStyle) => update({ buildUpPlay })}
            />
            <ChoiceField
              label="Tạo cơ hội"
              value={value.chanceCreation}
              options={PLAY_STYLE_OPTIONS}
              disabled={disabled}
              onChange={(chanceCreation: TacticsPlayStyle) => update({ chanceCreation })}
            />
          </>
        )}
        <LevelField
          label="Rộng"
          value={value.attackingWidth}
          max={10}
          disabled={disabled}
          onChange={(attackingWidth) => update({ attackingWidth })}
        />
        <LevelField
          label="Cầu thủ trong vòng cấm"
          value={value.playersInBox}
          max={10}
          disabled={disabled}
          onChange={(playersInBox) => update({ playersInBox })}
        />
        <LevelField
          label="Đá phạt góc"
          value={value.corners}
          max={5}
          disabled={disabled}
          onChange={(corners) => update({ corners })}
        />
        <LevelField
          label="Đá phạt"
          value={value.freeKicks}
          max={5}
          disabled={disabled}
          onChange={(freeKicks) => update({ freeKicks })}
        />
      </Section>
    </View>
  );
}

function Section({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Txt variant="h3" accessibilityRole="header">
          {title}
        </Txt>
        <Txt variant="small" tone="ash">
          {hint}
        </Txt>
      </View>
      {children}
    </View>
  );
}

/** logic.md 7.7: the six coach play styles, each with its traits, strengths and weaknesses. */
function PlayStylePicker({
  value,
  disabled,
  compact,
  onChange,
}: {
  value: CoachPlayStyle | null;
  disabled: boolean;
  compact: boolean;
  onChange: (value: CoachPlayStyle | null) => void;
}) {
  const selected = COACH_PLAY_STYLE_CARDS.find((card) => card.value === value) ?? null;

  return (
    <View style={styles.playStyles}>
      <View style={styles.playStylesHead}>
        <View style={styles.sectionHead}>
          <Txt variant="h3" accessibilityRole="header">
            Lối chơi HLV
          </Txt>
          <Txt variant="small" tone="ash">
            {selected
              ? `Đang chọn: ${selected.label} (${selected.english}).`
              : 'Chưa chọn lối chơi: đội đá theo "Xây dựng lối chơi" và "Tạo cơ hội" bên dưới.'}
          </Txt>
        </View>
        {selected ? (
          <Button label="Bỏ chọn" variant="quiet" disabled={disabled} onPress={() => onChange(null)} />
        ) : null}
      </View>

      <View accessibilityRole="radiogroup" accessibilityLabel="Lối chơi HLV" style={styles.playStyleList}>
        {COACH_PLAY_STYLE_CARDS.map((card) => {
          const active = card.value === value;
          return (
            <Pressable
              key={card.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: active, disabled }}
              accessibilityLabel={`${card.label}, ${card.english}`}
              disabled={disabled}
              onPress={() => {
                if (active) return;
                hapticTap();
                onChange(card.value);
              }}
              style={({ pressed }) => [
                styles.playStyle,
                active ? styles.playStyleActive : null,
                pressed && !active ? styles.pressed : null,
              ]}
            >
              <View style={styles.playStyleMark}>
                <Icon
                  name={active ? 'radiobox-marked' : 'radiobox-blank'}
                  size={22}
                  tone={active ? 'redInk' : 'smoke'}
                />
              </View>
              <View style={styles.playStyleText}>
                <View style={styles.playStyleName}>
                  <Txt variant="title">{card.label}</Txt>
                  <Txt variant="small" tone="ash">
                    {card.english}
                  </Txt>
                </View>
                <Txt variant="small" tone={active ? 'chalk' : 'ash'}>
                  {card.traits}
                </Txt>
                {compact && !active ? null : (
                  <View style={styles.playStyleNotes}>
                    <Txt variant="small" tone="ash">
                      <Txt variant="smallStrong">Điểm mạnh: </Txt>
                      {card.strengths}
                    </Txt>
                    <Txt variant="small" tone="ash">
                      <Txt variant="smallStrong">Điểm yếu: </Txt>
                      {card.weaknesses}
                    </Txt>
                  </View>
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** One choice out of a few: the web's select, laid out as chips. */
function ChoiceField<T extends string>({
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  disabled: boolean;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.field}>
      <Txt variant="smallStrong" tone="ash">
        {label}
      </Txt>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.chips}>
        {options.map((option) => {
          const active = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: active, disabled }}
              disabled={disabled}
              onPress={() => {
                if (active) return;
                hapticTap();
                onChange(option.value);
              }}
              style={({ pressed }) => [
                styles.chip,
                active ? styles.chipActive : null,
                pressed && !active ? styles.pressed : null,
              ]}
            >
              <Txt variant="bodyStrong" tone={active ? 'chalk' : 'ash'} numberOfLines={1}>
                {option.label}
              </Txt>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** A level from 1 to max: tap a step, drag along the bar, or use minus and plus. */
function LevelField({
  label,
  value,
  max,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  max: number;
  disabled: boolean;
  onChange: (value: number) => void;
}) {
  const trackRef = useRef<ComponentRef<typeof View>>(null);
  const level = Math.max(1, Math.min(max, Math.round(Number(value) || 1)));
  const latest = useRef({ level, max, disabled, onChange });
  latest.current = { level, max, disabled, onChange };

  function set(next: number) {
    const now = latest.current;
    const clamped = Math.max(1, Math.min(now.max, Math.round(next)));
    if (now.disabled || clamped === now.level) return;
    hapticTap();
    now.onChange(clamped);
  }

  // A sideways drag along the bar sets the level; an up or down drag still scrolls the page.
  const [responder] = useState(() => {
    const bounds = { x: 0, width: 0 };
    function fromPageX(pageX: number) {
      if (bounds.width <= 0) return;
      const now = latest.current;
      const ratio = (pageX - bounds.x) / bounds.width;
      const next = Math.max(1, Math.min(now.max, Math.ceil(ratio * now.max)));
      if (now.disabled || next === now.level) return;
      hapticTap();
      now.onChange(next);
    }
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_event, state) =>
        !latest.current.disabled && Math.abs(state.dx) > 8 && Math.abs(state.dx) > Math.abs(state.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (_event, state) => {
        bounds.width = 0;
        trackRef.current?.measureInWindow((x, _y, width) => {
          bounds.x = x;
          bounds.width = width;
          fromPageX(state.moveX || state.x0);
        });
      },
      onPanResponderMove: (_event, state) => fromPageX(state.moveX),
    });
  });

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min: 1, max, now: level, text: `${level}/${max}` }}
      accessibilityState={{ disabled }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'increment') set(level + 1);
        if (event.nativeEvent.actionName === 'decrement') set(level - 1);
      }}
      style={styles.field}
    >
      <View style={styles.levelHead}>
        <Txt variant="smallStrong" tone="ash" style={styles.levelLabel}>
          {label}
        </Txt>
        <Txt variant="figure">
          {level}/{max}
        </Txt>
      </View>
      <View style={styles.levelRow}>
        <IconButton
          icon="minus"
          label={`Giảm ${label}`}
          size={22}
          disabled={disabled || level <= 1}
          onPress={() => set(level - 1)}
          style={styles.levelStep}
        />
        <View ref={trackRef} collapsable={false} {...responder.panHandlers} style={styles.track}>
          {Array.from({ length: max }, (_, index) => (
            <Pressable
              key={index}
              accessible={false}
              disabled={disabled}
              onPress={() => set(index + 1)}
              style={styles.trackStep}
            >
              <View style={[styles.trackBar, index < level ? styles.trackBarOn : null]} />
            </Pressable>
          ))}
        </View>
        <IconButton
          icon="plus"
          label={`Tăng ${label}`}
          size={22}
          disabled={disabled || level >= max}
          onPress={() => set(level + 1)}
          style={styles.levelStep}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.xl },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.6 },
  section: { gap: space.lg, borderTopWidth: 1, borderTopColor: color.line, paddingTop: space.xl },
  sectionHead: { flex: 1, gap: 2 },
  field: { gap: space.sm },

  playStyles: { gap: space.md },
  playStylesHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  // Each row carries the line above it: the section that follows draws the closing line.
  playStyleList: {},
  playStyle: {
    flexDirection: 'row',
    gap: space.sm,
    minHeight: 56,
    paddingVertical: space.md,
    paddingRight: space.md,
    borderTopWidth: 1,
    borderTopColor: color.line,
    borderLeftWidth: 3,
    borderLeftColor: 'transparent',
  },
  playStyleActive: { backgroundColor: color.redDeep, borderLeftColor: color.red },
  playStyleMark: { width: 34, alignItems: 'center', paddingTop: 1 },
  playStyleText: { flex: 1, gap: space.xs },
  playStyleName: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: space.sm },
  playStyleNotes: { gap: space.xs, marginTop: 2 },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    minHeight: 44,
    paddingHorizontal: space.lg,
    justifyContent: 'center',
    backgroundColor: color.slate,
    borderRadius: radius.sm,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  chipActive: { backgroundColor: color.redDeep, borderBottomColor: color.red },

  levelHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.md },
  levelLabel: { flex: 1 },
  levelRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  levelStep: { backgroundColor: color.slate, borderRadius: radius.sm },
  track: { flex: 1, flexDirection: 'row', height: 44, gap: 3, marginHorizontal: space.xs },
  trackStep: { flex: 1, justifyContent: 'center' },
  trackBar: { height: 12, backgroundColor: color.line },
  trackBarOn: { backgroundColor: color.chalk },
});
