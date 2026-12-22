/**
 * The club's kits (logic.md 6.6 UI1): the home and the away shirt, edited with
 * a live preview. The rules are checked here while the manager chooses and
 * again by the server when he saves.
 */
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { KitShirt } from '@/components/KitShirt';
import { useSaveTeamKit, useTeamKit } from '@/hooks/useKit';
import { useTeam } from '@/hooks/useTeam';
import { useT, type TFunction } from '@/i18n';
import {
  checkTeamKits,
  getGoalkeeperKit,
  KIT_LABELS,
  KIT_PALETTE,
  KIT_PATTERNS,
  kitColourName,
  kitPatternLabel,
  numberReadsOn,
  pickNumberColour,
  sameKit,
} from '@/lib/kit';
import { color, radius, space } from '@/theme';
import type { KitDesign, KitPattern, TeamKits } from '@/types';
import { Button, EmptyState, hapticTap, Loading, Notice, Screen, ScreenHeader, Segmented, Txt } from '@/ui';

type KitSide = 'home' | 'away';
type ColourPart = 'primary' | 'secondary' | 'number';
/** What the editor has just done by itself. Kept as a fact, so it is said in the language of the moment. */
type EditorNote = { kind: 'numberChanged'; number: string } | { kind: 'defaultRestored' } | null;

/** The number on the preview shirts. */
const PREVIEW_NUMBER = 10;
const SWATCH = 44;

function describeKit(kit: KitDesign, t: TFunction) {
  const facts = {
    pattern: kitPatternLabel(kit.pattern),
    primary: kitColourName(kit.primary).toLowerCase(),
    secondary: kitColourName(kit.secondary).toLowerCase(),
  };
  return kit.pattern === 'solid' ? t('kit.describeSolid', facts) : t('kit.describePatterned', facts);
}

function PatternPicker({ kit, onPick }: { kit: KitDesign; onPick: (pattern: KitPattern) => void }) {
  const t = useT();
  return (
    <View accessibilityRole="radiogroup" style={styles.patterns}>
      {KIT_PATTERNS.map((item) => {
        const selected = kit.pattern === item.value;
        return (
          <Pressable
            key={item.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={t('kit.patternA11y', { pattern: item.label.toLowerCase() })}
            onPress={() => {
              if (selected) return;
              hapticTap();
              onPick(item.value);
            }}
            style={[styles.pattern, selected ? styles.patternOn : null]}
          >
            <KitShirt kit={{ ...kit, pattern: item.value }} size={40} />
            <Txt variant="micro" tone={selected ? 'ink' : 'ash'} numberOfLines={1}>
              {item.label}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

function ColourPicker({
  title,
  hint,
  value,
  onPick,
  isBlocked,
}: {
  title: string;
  hint: string;
  value: string;
  onPick: (hex: string) => void;
  /** A colour that cannot be chosen here (a number nobody could read). */
  isBlocked?: (hex: string) => boolean;
}) {
  const t = useT();
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Txt variant="h3" accessibilityRole="header">
          {title}
        </Txt>
        <Txt variant="small" tone="ash" numberOfLines={1} style={styles.sectionValue}>
          {kitColourName(value)}
        </Txt>
      </View>
      <Txt variant="small" tone="ash">
        {hint}
      </Txt>
      <View accessibilityRole="radiogroup" style={styles.swatches}>
        {KIT_PALETTE.map((item) => {
          const selected = item.hex === value;
          const blocked = Boolean(isBlocked?.(item.hex));
          return (
            <Pressable
              key={item.hex}
              accessibilityRole="radio"
              accessibilityState={{ selected, disabled: blocked }}
              accessibilityLabel={blocked ? t('kit.colourBlockedA11y', { colour: item.name }) : item.name}
              disabled={blocked}
              onPress={() => {
                if (selected) return;
                hapticTap();
                onPick(item.hex);
              }}
              style={[styles.swatch, selected ? styles.swatchOn : null]}
            >
              <View style={[styles.swatchFill, { backgroundColor: item.hex }, blocked ? styles.swatchBlocked : null]}>
                {selected ? <View style={[styles.swatchMark, { backgroundColor: pickNumberColour(item.hex) }]} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Editor({ teamId, saved, defaults }: { teamId: number; saved: TeamKits; defaults: TeamKits }) {
  const save = useSaveTeamKit(teamId);
  const [side, setSide] = useState<KitSide>('home');
  const [draft, setDraft] = useState<TeamKits>(saved);
  const [note, setNote] = useState('');
  const [savedNote, setSavedNote] = useState('');

  // The server's answer after a save is the new starting point.
  useEffect(() => {
    setDraft(saved);
  }, [saved]);

  const kit = draft[side];
  const other = draft[side === 'home' ? 'away' : 'home'];
  const problem = useMemo(() => checkTeamKits(draft), [draft]);
  const goalkeeper = useMemo(() => getGoalkeeperKit([draft.home, draft.away]), [draft]);
  const changed = !sameKit(draft.home, saved.home) || !sameKit(draft.away, saved.away);
  const isDefault = sameKit(draft.home, defaults.home) && sameKit(draft.away, defaults.away);

  function change(next: KitDesign, message = '') {
    setDraft((current) => ({ ...current, [side]: next }));
    setNote(message);
    setSavedNote('');
    save.reset();
  }

  function pickColour(part: ColourPart, hex: string) {
    if (part !== 'primary' || numberReadsOn(kit.number, hex)) {
      change({ ...kit, [part]: hex });
      return;
    }
    // The old number colour would vanish on the new shirt: say what was changed, never change it silently.
    const number = pickNumberColour(hex);
    change(
      { ...kit, primary: hex, number },
      `Màu số đã đổi sang ${kitColourName(number).toLowerCase()} để đọc được trên màu chính mới.`,
    );
  }

  return (
    <>
      <Segmented options={SIDES} value={side} onChange={setSide} />

      <View style={styles.preview}>
        <KitShirt kit={kit} size={148} number={PREVIEW_NUMBER} label={KIT_LABELS[side]} />
        <View style={styles.previewText}>
          <Txt variant="h2" accessibilityRole="header">
            {KIT_LABELS[side]}
          </Txt>
          <Txt variant="small" tone="ash">
            {describeKit(kit)}
          </Txt>
          <View style={styles.others}>
            <View style={styles.other}>
              <KitShirt kit={other} size={44} label={KIT_LABELS[side === 'home' ? 'away' : 'home']} />
              <Txt variant="micro" tone="ash" numberOfLines={1}>
                {side === 'home' ? 'Sân khách' : 'Sân nhà'}
              </Txt>
            </View>
            <View style={styles.other}>
              <KitShirt kit={goalkeeper} size={44} label="Áo thủ môn" />
              <Txt variant="micro" tone="ash" numberOfLines={1}>
                Thủ môn
              </Txt>
            </View>
          </View>
        </View>
      </View>
      <Txt variant="small" tone="ash">
        Áo thủ môn tự chọn màu để khác cả hai áo. Khi áo sân nhà của hai đội trùng màu, đội khách mặc áo sân khách.
      </Txt>

      <View style={styles.section}>
        <Txt variant="h3" accessibilityRole="header">
          Kiểu áo
        </Txt>
        <PatternPicker kit={kit} onPick={(pattern) => change({ ...kit, pattern })} />
      </View>

      <ColourPicker
        title="Màu chính"
        hint="Màu nền của áo."
        value={kit.primary}
        onPick={(hex) => pickColour('primary', hex)}
      />
      <ColourPicker
        title="Màu phụ"
        hint="Màu của hoa văn, cổ áo và viền tay áo."
        value={kit.secondary}
        onPick={(hex) => pickColour('secondary', hex)}
      />
      <ColourPicker
        title="Màu số"
        hint="Màu bị làm mờ là màu khó đọc trên màu chính."
        value={kit.number}
        onPick={(hex) => pickColour('number', hex)}
        isBlocked={(hex) => !numberReadsOn(hex, kit.primary)}
      />

      <View style={styles.footer}>
        {note ? <Notice>{note}</Notice> : null}
        {problem ? <Notice tone="error">{problem}</Notice> : null}
        {save.error ? <Notice tone="error">{save.error.message}</Notice> : null}
        {savedNote ? <Notice tone="ok">{savedNote}</Notice> : null}
        <Button
          label={save.isPending ? 'Đang lưu áo đấu…' : 'Lưu áo đấu'}
          size="lg"
          full
          disabled={!changed || Boolean(problem) || save.isPending}
          onPress={() => {
            setNote('');
            save.mutate(draft, { onSuccess: () => setSavedNote('Đã lưu áo đấu.') });
          }}
        />
        <Button
          label="Về áo mặc định"
          variant="quiet"
          full
          disabled={isDefault || save.isPending}
          onPress={() => {
            setDraft(defaults);
            setSavedNote('');
            save.reset();
            setNote('Đã đưa cả hai áo về mặc định. Bấm Lưu áo đấu để giữ thay đổi.');
          }}
        />
      </View>
    </>
  );
}

export function KitScreen() {
  const team = useTeam();
  const kit = useTeamKit(team.teamId);

  return (
    <Screen
      header={
        <ScreenHeader
          title="Áo đấu"
          hint={team.teamName ? `Áo sân nhà và sân khách của ${team.teamName}.` : undefined}
        />
      }
      contentStyle={styles.content}
    >
      {kit.data ? (
        <Editor teamId={team.teamId} saved={kit.data.kits} defaults={kit.data.defaults} />
      ) : kit.isError ? (
        <EmptyState
          title="Chưa tải được áo đấu"
          hint={`${kit.error.message} Kiểm tra mạng rồi tải lại.`}
          actionLabel={kit.isRefetching ? 'Đang tải lại…' : 'Tải lại'}
          onAction={() => void kit.refetch()}
        />
      ) : (
        <Loading label="Đang tải áo đấu…" />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.lg, paddingTop: space.xs },
  preview: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  previewText: { flex: 1, gap: space.xs },
  others: { flexDirection: 'row', gap: space.lg, paddingTop: space.sm },
  other: { alignItems: 'center', gap: 2 },
  section: { gap: space.sm, paddingTop: space.md, borderTopWidth: 1, borderTopColor: color.line },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.md },
  sectionValue: { flexShrink: 1, textAlign: 'right' },
  patterns: { flexDirection: 'row', gap: space.xs },
  pattern: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    minHeight: 72,
    paddingVertical: space.sm,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: color.paper,
    backgroundColor: color.mist,
  },
  patternOn: { borderColor: color.ink, backgroundColor: color.paper },
  swatches: { flexDirection: 'row', flexWrap: 'wrap' },
  swatch: {
    width: SWATCH,
    height: SWATCH,
    padding: 4,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: color.paper,
  },
  swatchOn: { borderColor: color.ink },
  // The hairline keeps the white swatch on the white page.
  swatchFill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 2,
    borderWidth: 1,
    borderColor: color.line,
  },
  swatchBlocked: { opacity: 0.22 },
  swatchMark: { width: 8, height: 8, borderRadius: 1 },
  footer: { gap: space.md, paddingTop: space.md, borderTopWidth: 1, borderTopColor: color.line },
});
