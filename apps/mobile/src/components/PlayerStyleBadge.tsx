import { StyleSheet, View } from 'react-native';
import { useLanguage, useT, type Language } from '@/i18n';
import {
  getPlayerStylePositions,
  isPlayerStyleActive,
  isPlayerStyleKey,
  PLAYER_STYLE_INFO,
  type PlayerStyleInfo,
} from '@/lib/playerStyle';
import { storyPositionLabel } from '@/lib/story';
import { color, radius, space } from '@/theme';
import { Txt } from '@/ui';

/**
 * How a style is named on screen. Its English name is a proper name, shown in
 * both languages; Vietnamese puts the Vietnamese name in front of it.
 */
function styleNames(info: PlayerStyleInfo, language: Language) {
  const name = language === 'vi' ? info.vi : info.en;
  const english = name === info.en ? null : info.en;
  return { name, english, full: english ? `${name}, ${english}` : name };
}

/**
 * logic.md 5.10 ST8: the card's player style. With `position` (the slot he
 * plays), the badge is greyed out when the style does not work there (ST3).
 */
export function PlayerStyleBadge({
  style,
  position,
  compact = false,
  showEmpty = false,
}: {
  style?: string | null;
  position?: string | null;
  /** One name only: the Vietnamese one in Vietnamese, the English one in English. */
  compact?: boolean;
  /** Show "Không có style" ("No style") instead of nothing. */
  showEmpty?: boolean;
}) {
  const t = useT();
  const language = useLanguage();
  if (!isPlayerStyleKey(style)) {
    return showEmpty ? (
      <View style={styles.badge}>
        <Txt variant="small" tone="ash" numberOfLines={1}>
          {t('players.style.none')}
        </Txt>
      </View>
    ) : null;
  }
  const names = styleNames(PLAYER_STYLE_INFO[style], language);
  const inactive = Boolean(position) && !isPlayerStyleActive(style, position);

  return (
    <View
      accessible
      accessibilityLabel={
        inactive
          ? t('players.style.inactiveA11y', { style: names.full, position: storyPositionLabel(position) })
          : names.full
      }
      style={styles.badge}
    >
      <Txt variant="smallStrong" tone={inactive ? 'smoke' : 'ink'} numberOfLines={1} style={styles.name}>
        {names.name}
      </Txt>
      {compact || !names.english ? null : (
        <Txt variant="small" tone={inactive ? 'smoke' : 'ash'} numberOfLines={1} style={styles.name}>
          {names.english}
        </Txt>
      )}
    </View>
  );
}

function DetailRow({ label, children }: { label: string; children: string }) {
  return (
    <View style={styles.row}>
      <Txt variant="smallStrong" tone="ash" style={styles.rowLabel}>
        {label}
      </Txt>
      <Txt variant="small" style={styles.rowText}>
        {children}
      </Txt>
    </View>
  );
}

/** ST8: the style block of the player profile. */
export function PlayerStyleDetail({
  style,
  position,
}: {
  style?: string | null;
  /** His main position: says whether the style works there. */
  position?: string | null;
}) {
  const t = useT();
  const language = useLanguage();
  if (!isPlayerStyleKey(style)) {
    return (
      <View accessibilityLabel={t('players.style.title')} style={styles.detail}>
        <Txt variant="h3">{t('players.style.none')}</Txt>
        <Txt variant="small" tone="ash">
          {t('players.style.noneHint')}
        </Txt>
      </View>
    );
  }
  // The four descriptions are read here, on each render, so they follow the language.
  const info = PLAYER_STYLE_INFO[style];
  const names = styleNames(info, language);
  const inactive = Boolean(position) && !isPlayerStyleActive(style, position);
  const worksAt = getPlayerStylePositions(style).join(', ');

  return (
    <View accessibilityLabel={t('players.style.title')} style={styles.detail}>
      <View>
        <Txt variant="h3" tone={inactive ? 'ash' : 'ink'}>
          {names.name}
        </Txt>
        {names.english ? (
          <Txt variant="small" tone="ash">
            {names.english}
          </Txt>
        ) : null}
      </View>
      {inactive ? (
        <Txt variant="smallStrong" tone="danger">
          {t('players.style.inactive', { position: storyPositionLabel(position), positions: worksAt })}
        </Txt>
      ) : null}
      <View>
        <DetailRow label={t('players.style.traits')}>{info.traits}</DetailRow>
        <DetailRow label={t('players.style.strengths')}>{info.strengths}</DetailRow>
        <DetailRow label={t('players.style.weaknesses')}>{info.weaknesses}</DetailRow>
        <DetailRow label={t('players.style.pairsWith')}>{info.pairsWith}</DetailRow>
        <DetailRow label={t('players.style.activeAt')}>{worksAt}</DetailRow>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    maxWidth: '100%',
    gap: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.sm,
    backgroundColor: color.fog,
  },
  name: { flexShrink: 1 },
  detail: { gap: space.sm },
  row: {
    flexDirection: 'row',
    gap: space.md,
    paddingVertical: space.sm,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  rowLabel: { width: 92 },
  rowText: { flex: 1 },
});
