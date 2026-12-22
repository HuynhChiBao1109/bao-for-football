import { StyleSheet, View } from 'react-native';
import {
  getPlayerStylePositions,
  isPlayerStyleActive,
  isPlayerStyleKey,
  PLAYER_STYLE_INFO,
} from '@/lib/playerStyle';
import { storyPositionLabel } from '@/lib/story';
import { color, radius, space } from '@/theme';
import { Txt } from '@/ui';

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
  /** Vietnamese name only. */
  compact?: boolean;
  /** Show "Không có style" instead of nothing. */
  showEmpty?: boolean;
}) {
  if (!isPlayerStyleKey(style)) {
    return showEmpty ? (
      <View style={styles.badge}>
        <Txt variant="small" tone="smoke" numberOfLines={1}>
          Không có style
        </Txt>
      </View>
    ) : null;
  }
  const info = PLAYER_STYLE_INFO[style];
  const inactive = Boolean(position) && !isPlayerStyleActive(style, position);
  const fullName = `${info.vi}, ${info.en}`;

  return (
    <View
      accessible
      accessibilityLabel={
        inactive ? `${fullName}: không hoạt động ở vị trí ${storyPositionLabel(position)}` : fullName
      }
      style={styles.badge}
    >
      <Txt variant="smallStrong" tone={inactive ? 'smoke' : 'chalk'} numberOfLines={1} style={styles.name}>
        {info.vi}
      </Txt>
      {compact ? null : (
        <Txt variant="small" tone={inactive ? 'smoke' : 'ash'} numberOfLines={1} style={styles.name}>
          {info.en}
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
  if (!isPlayerStyleKey(style)) {
    return (
      <View accessibilityLabel="Style cầu thủ" style={styles.detail}>
        <Txt variant="h3">Không có style</Txt>
        <Txt variant="small" tone="ash">
          Cầu thủ này không có style riêng: đá theo chiến thuật của đội.
        </Txt>
      </View>
    );
  }
  const info = PLAYER_STYLE_INFO[style];
  const inactive = Boolean(position) && !isPlayerStyleActive(style, position);
  const worksAt = getPlayerStylePositions(style).join(', ');

  return (
    <View accessibilityLabel="Style cầu thủ" style={styles.detail}>
      <View>
        <Txt variant="h3" tone={inactive ? 'ash' : 'chalk'}>
          {info.vi}
        </Txt>
        <Txt variant="small" tone="ash">
          {info.en}
        </Txt>
      </View>
      {inactive ? (
        <Txt variant="smallStrong" tone="redInk">
          Không hoạt động ở vị trí {storyPositionLabel(position)}. Xếp cầu thủ vào {worksAt} để style có tác dụng.
        </Txt>
      ) : null}
      <View>
        <DetailRow label="Đặc trưng">{info.traits}</DetailRow>
        <DetailRow label="Điểm mạnh">{info.strengths}</DetailRow>
        <DetailRow label="Điểm yếu">{info.weaknesses}</DetailRow>
        <DetailRow label="Hợp với">{info.pairsWith}</DetailRow>
        <DetailRow label="Hoạt động ở">{worksAt}</DetailRow>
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
    backgroundColor: color.slate,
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
