import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';
import { InstructionMark } from '@/components/instructions/InstructionMark';
import { gradeOf, playerImage } from '@/features/players/playerDisplay';
import { useT } from '@/i18n';
import { shirtNumberLabel } from '@/lib/kit';
import { playerOverall } from '@/lib/lineupRating';
import type { InstructionMarks } from '@/lib/playerInstructions';
import { DEFAULT_PLAYER_SOURCE } from '@/lib/referenceImage';
import { color, font, gradeTint } from '@/theme';
import type { UserPlayerCard } from '@/types';
import { GameImage, Icon, Txt } from '@/ui';

/** The card every size is scaled from (points). */
const BASE_WIDTH = 56;
const RATIO = 1.36;
/** How far the top and bottom edges come to a point. */
const PEAK = 0.085;
const PLATE = 17;
/** Room around the card for its light. */
const HALO = 8;

/** Width and height of the whole card with its name plate. */
export function squadCardSize(width: number) {
  return { width, face: Math.round(width * RATIO), height: Math.round(width * RATIO) + PLATE };
}

type SquadCardProps = {
  width: number;
  /** The role he plays here, or his own position on the bench. */
  position: string;
  /** null: nobody in this slot yet. */
  card: UserPlayerCard | null;
  /** What the plate under the card says. */
  name: string;
  selected?: boolean;
  dimmed?: boolean;
  /** He is well away from his own positions. */
  misfit?: boolean;
  /** logic.md 7.8 IU3: he has instructions that work at this slot. */
  marks?: InstructionMarks | null;
};

/**
 * A footballer as a card: the metal and the stars follow the grade of his overall, the number on
 * it is the overall itself (logic.md 5.8 G1), and the shirt number sits under the position
 * (logic.md 6.6 UI6). Only a picture: whoever shows it makes it a button and gives it its words.
 */
export const SquadCard = memo(function SquadCard({
  width,
  position,
  card,
  name,
  selected,
  dimmed,
  misfit,
  marks,
}: SquadCardProps) {
  const t = useT();
  const { face, height } = squadCardSize(width);
  const size = width / BASE_WIDTH;
  const peak = Math.round(face * PEAK);
  const overall = card ? Math.round(playerOverall(card)) : 0;
  const grade = gradeOf(overall);
  const tint = gradeTint[card ? grade.tint : 'steel'];
  const stars = card ? grade.stars : 0;
  const edge = selected ? color.white : tint.edge;
  const light = selected ? color.cyan : tint.edge;
  const shape = `0,${peak} ${width / 2},0 ${width},${peak} ${width},${face - peak} ${width / 2},${face} 0,${face - peak}`;
  const plateTop = face + 2;
  const plateBottom = face + PLATE - 1;
  const plateMid = (plateTop + plateBottom) / 2;
  const plate = `-1,${plateMid} 5,${plateTop} ${width - 5},${plateTop} ${width + 1},${plateMid} ${width - 5},${plateBottom} 5,${plateBottom}`;
  // One card is like the next of its metal: the ids may repeat between drawings, never their content.
  const id = `${tint.base.slice(1)}${face}`;

  return (
    <View style={[{ width, height }, dimmed ? styles.dimmed : null]}>
      <View style={styles.drawing}>
        <Svg width={width + HALO * 2} height={height + HALO * 2} viewBox={`${-HALO} ${-HALO} ${width + HALO * 2} ${height + HALO * 2}`}>
          <Defs>
            <LinearGradient id={`card${id}`} x1="0" y1="1" x2="1" y2="0">
              <Stop offset="0" stopColor={tint.dark} />
              <Stop offset="1" stopColor={tint.base} />
            </LinearGradient>
          </Defs>
          {[10, 6, 3].map((ring, index) => (
            <Polygon
              key={ring}
              points={shape}
              fill="none"
              stroke={light}
              strokeWidth={ring}
              strokeOpacity={(selected ? 0.24 : 0.08) + index * (selected ? 0.16 : 0.07)}
              strokeLinejoin="round"
            />
          ))}
          <Polygon points={shape} fill={card ? `url(#card${id})` : color.scrim} />
        </Svg>
      </View>

      {card ? (
        <View style={[styles.picture, { top: peak, height: face - peak * 2 }]}>
          <GameImage
            source={playerImage(card)}
            fallback={DEFAULT_PLAYER_SOURCE}
            size={face - peak * 2}
            width={width}
            fit="cover"
          />
        </View>
      ) : (
        <View style={[styles.picture, styles.free, { top: 0, height: face }]}>
          <Icon name="plus" size={Math.round(24 * size)} tone="white" />
        </View>
      )}

      <View style={styles.drawing}>
        <Svg width={width + HALO * 2} height={height + HALO * 2} viewBox={`${-HALO} ${-HALO} ${width + HALO * 2} ${height + HALO * 2}`}>
          <Defs>
            <LinearGradient id={`foot${id}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={tint.dark} stopOpacity={0} />
              <Stop offset="0.45" stopColor={tint.dark} stopOpacity={0.85} />
              <Stop offset="1" stopColor={tint.dark} stopOpacity={1} />
            </LinearGradient>
            <LinearGradient id={`side${id}`} x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={tint.dark} stopOpacity={0.9} />
              <Stop offset="1" stopColor={tint.dark} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          {card ? (
            <>
              <Rect x={0} y={peak} width={width * 0.62} height={face * 0.5} fill={`url(#side${id})`} />
              <Rect x={0} y={face * 0.5} width={width} height={face * 0.5 - peak} fill={`url(#foot${id})`} />
            </>
          ) : null}
          <Polygon
            points={shape}
            fill="none"
            stroke={edge}
            strokeWidth={selected ? 2.5 : 1.5}
            strokeLinejoin="round"
            strokeDasharray={card ? undefined : '5 4'}
          />
          <Polygon points={plate} fill={selected ? color.white : color.deep} stroke={edge} strokeWidth={1} />
        </Svg>
      </View>

      <View style={[styles.corner, { top: peak + 1 }]}>
        <Txt
          tone={misfit ? 'danger' : 'white'}
          numberOfLines={1}
          style={[styles.position, { fontSize: 13 * size, lineHeight: 15 * size }]}
        >
          {position}
        </Txt>
        {card ? (
          <Txt tone="frost" numberOfLines={1} style={[styles.position, { fontSize: 11 * size, lineHeight: 13 * size }]}>
            {shirtNumberLabel(card.shirtNumber)}
          </Txt>
        ) : null}
      </View>

      {marks ? (
        <View style={[styles.marks, { top: peak + 2 }]}>
          {marks.man || marks.other ? <InstructionMark kind={marks.man ? 'man' : 'other'} size={8} pad={12} /> : null}
          {marks.forward ? <InstructionMark kind="forward" size={8} pad={12} /> : null}
        </View>
      ) : null}

      {card ? (
        <View style={[styles.foot, { bottom: PLATE + peak - 1 }]}>
          <View>
            <View style={styles.stars}>
              {Array.from({ length: stars }, (_, index) => (
                <Icon key={index} name="star" size={Math.round(7 * size)} tone="gold" />
              ))}
            </View>
            <Txt tone="white" numberOfLines={1} style={[styles.level, { fontSize: 9 * size, lineHeight: 11 * size }]}>
              {t('squad.cardLevel', { level: card.level })}
            </Txt>
          </View>
          <Txt tone="white" style={[styles.overall, { fontSize: 19 * size, lineHeight: 20 * size }]}>
            {overall}
          </Txt>
        </View>
      ) : null}

      <View style={styles.plate}>
        <Txt
          tone={selected ? 'deep' : card ? 'white' : 'frost'}
          center
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
          style={styles.plateText}
        >
          {name}
        </Txt>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  dimmed: { opacity: 0.45 },
  drawing: { position: 'absolute', left: -HALO, top: -HALO, pointerEvents: 'none' },
  picture: { position: 'absolute', left: 1, right: 1, overflow: 'hidden', alignItems: 'center' },
  free: { justifyContent: 'center' },
  corner: { position: 'absolute', left: 4, alignItems: 'flex-start' },
  position: { fontFamily: font.displayBold },
  marks: { position: 'absolute', right: 3, gap: 2 },
  foot: {
    position: 'absolute',
    left: 4,
    right: 4,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  stars: { flexDirection: 'row' },
  level: { fontFamily: font.bodySemi },
  overall: { fontFamily: font.display },
  plate: { position: 'absolute', left: 3, right: 3, bottom: 1, height: PLATE - 3, justifyContent: 'center' },
  plateText: { fontFamily: font.bodySemi, fontSize: 10, lineHeight: 13 },
});
