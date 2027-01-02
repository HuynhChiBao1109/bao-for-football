/**
 * A lineup to look at (pre-match, leaderboard): a portrait pitch, attacking upward, own
 * goalkeeper at the bottom, with one token per slot. The lineup is set on the board with
 * the player cards: features/squad/LineupBoard.
 *
 * Coordinates are the web's: x 0-100 across, y 0-100 goal to goal.
 */
import { memo, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Rect } from 'react-native-svg';
import { InstructionMark } from '@/components/instructions/InstructionMark';
import {
  DISC,
  MARK_OFFSET_X,
  MARK_OFFSET_Y,
  MARK_PAD,
  MARK_SIZE,
  PLATE_GAP,
  PLATE_HEIGHT,
  RING_REACH,
  TOKEN_HEIGHT,
  TOKEN_WIDTH,
  placeLineupPlates,
  type PlatePlace,
} from '@/components/lineupPitchLayout';
import { useT } from '@/i18n';
import { shirtNumberLabel } from '@/lib/kit';
import type { InstructionMarks } from '@/lib/playerInstructions';
import { color, font } from '@/theme';
import { Tut } from '@/tutorial/targets';
import { Txt } from '@/ui';
import { useHoldDrag } from './useHoldDrag';

export type PitchToken = {
  slotId: string;
  /** The role written on the disc. */
  label: string;
  x: number;
  y: number;
  /** The player's name under the disc; null for an empty slot. */
  name: string | null;
  /**
   * The player's shirt number (logic.md 6.6 UI6), written at the foot of the disc.
   * null = he has none yet: the dash is shown. Left out = no number is known here
   * (an empty slot, a player whose card is not loaded): nothing is drawn.
   */
  number?: number | null;
  /**
   * logic.md 7.8 IU3: the player has instructions that work at this slot. Shown
   * as marks on ink pads at the two ends of the band at the foot of the disc,
   * beside his number.
   */
  marks?: InstructionMarks | null;
  /** Guided-tour names of this token. */
  tut?: string | string[];
  accessibilityLabel?: string;
};

type LineupPitchProps = {
  tokens: PitchToken[];
  height: number;
  selectedSlotId?: string | null;
  onPressToken?: (slotId: string) => void;
  /** Drawn over the grass, under the tokens (a status plate, for example). */
  children?: ReactNode;
};

/** The marked field sits inside the grass so tokens on the touchline stay whole. */
const INSET_X = 22;
const INSET_Y = 14;
const STRIPES = 10;
/** Quiet lines, so the tokens lead, yet strong enough to read on daylight grass. */
const MARK_OPACITY = 0.45;

/**
 * logic.md 6.6 UI6: the shirt number is written inside the disc, in an ink band
 * at its foot, so it takes no room outside the token. Tokens stand as close as
 * 50 points on a 360-point phone, and a badge on a corner of the disc would
 * cover the name plate of the player in front.
 */
const NUMBER_BAND = 13;
/** The ink edge of a filled disc: what stands in the disc is placed inside it. */
const DISC_EDGE = 1;
/**
 * logic.md 7.8 IU3: the instruction marks stand at the two ends of the same band, left
 * and right of the number, each on a round ink pad that rises over the band into the
 * cyan. That gives a shape eight points of room, where five fitted between the number
 * and the rim. Their size and place are lineupPitchLayout's, which keeps them inside
 * the disc: they change nothing of the token's footprint, and no plate, disc or ring
 * of a neighbour is nearer to them than to the disc itself.
 */
/** The pad of a mark, from the side of the band and from its top (under 0: it rises over the band). */
const MARK_INSET_X = DISC / 2 - DISC_EDGE - MARK_OFFSET_X - MARK_PAD / 2;
const MARK_INSET_Y = MARK_OFFSET_Y - MARK_PAD / 2 - (DISC / 2 - DISC_EDGE - NUMBER_BAND);
/** What a player without a number shows, as everywhere else. */
const NO_NUMBER = shirtNumberLabel(null);

type Field = { left: number; top: number; width: number; height: number };

/**
 * How a token says that it is the chosen slot, beside `accessibilityState`, which the web
 * build does not read. On a phone `aria-selected` is the selected state. On the web a
 * button is not read as selected: one that can be pressed says `aria-pressed` (a prop
 * react-native-web takes and React Native's types do not list), and a token that is only
 * shown says nothing.
 */
function chosenProps(selected: boolean, interactive: boolean): object | null {
  if (Platform.OS !== 'web') return { 'aria-selected': selected };
  return interactive ? { 'aria-pressed': selected } : null;
}

/** The centre of a token's disc, in points. The slot is the middle of the token: the disc with its plate under it. */
function discCentre(token: Pick<PitchToken, 'x' | 'y'>, field: Field) {
  return {
    x: field.left + (token.x / 100) * field.width,
    y: field.top + (token.y / 100) * field.height - (TOKEN_HEIGHT - DISC) / 2,
  };
}

function PitchMarkings({ width, height, field }: { width: number; height: number; field: Field }) {
  const stripe = height / STRIPES;
  const midX = field.left + field.width / 2;
  const midY = field.top + field.height / 2;
  const boxWidth = field.width * 0.593;
  const boxDepth = field.height * 0.157;
  const goalAreaWidth = field.width * 0.269;
  const goalAreaDepth = field.height * 0.052;
  const goalWidth = field.width * 0.108;
  const spot = field.height * 0.105;
  const line ={ stroke: color.white, strokeOpacity: MARK_OPACITY, strokeWidth: 1.5, fill: 'none' } as const;

  return (
    <Svg width={width} height={height} style={styles.markings}>
      {Array.from({ length: STRIPES }, (_, index) => (
        <Rect
          key={index}
          x={0}
          y={index * stripe}
          width={width}
          height={stripe + 0.5}
          fill={index % 2 === 0 ? color.grass : color.grassDark}
        />
      ))}
      <Rect x={field.left} y={field.top} width={field.width} height={field.height} {...line} />
      <Line x1={field.left} y1={midY} x2={field.left + field.width} y2={midY} {...line} />
      <Circle cx={midX} cy={midY} r={field.width * 0.135} {...line} />
      <Circle cx={midX} cy={midY} r={2} fill={color.white} fillOpacity={MARK_OPACITY} />
      {/* The goal being attacked. */}
      <Rect x={midX - boxWidth / 2} y={field.top} width={boxWidth} height={boxDepth} {...line} />
      <Rect x={midX - goalAreaWidth / 2} y={field.top} width={goalAreaWidth} height={goalAreaDepth} {...line} />
      <Rect x={midX - goalWidth / 2} y={field.top - 6} width={goalWidth} height={6} {...line} />
      <Circle cx={midX} cy={field.top + spot} r={2} fill={color.white} fillOpacity={MARK_OPACITY} />
      {/* The goal being defended. */}
      <Rect
        x={midX - boxWidth / 2}
        y={field.top + field.height - boxDepth}
        width={boxWidth}
        height={boxDepth}
        {...line}
      />
      <Rect
        x={midX - goalAreaWidth / 2}
        y={field.top + field.height - goalAreaDepth}
        width={goalAreaWidth}
        height={goalAreaDepth}
        {...line}
      />
      <Rect x={midX - goalWidth / 2} y={field.top + field.height} width={goalWidth} height={6} {...line} />
      <Circle cx={midX} cy={field.top + field.height - spot} r={2} fill={color.white} fillOpacity={MARK_OPACITY} />
    </Svg>
  );
}

type TokenProps = {
  token: PitchToken;
  field: Field;
  /** Where the name plate goes, so that it meets no other token (lineupPitchLayout). */
  plate: PlatePlace;
  selected: boolean;
  onPress?: (slotId: string) => void;
};

const Token = memo(function Token(props: TokenProps) {
  // Memoised: it reads the language itself, so a change of language draws it again.
  const t = useT();
  const { token, field, plate, selected } = props;
  const interactive = Boolean(props.onPress);
  const latest = useRef(props);
  latest.current = props;

  const press = useHoldDrag({ onPress: () => latest.current.onPress?.(latest.current.token.slotId) }, interactive);

  const empty = token.name === null;
  // The dash for a player without a number; null where there is no player or no number is known.
  const numberText = empty || token.number === undefined ? null : shirtNumberLabel(token.number);
  const hasNumber = numberText !== null && numberText !== NO_NUMBER;
  const marks = empty ? null : (token.marks ?? null);
  // The band is there for the number, or for the marks of a player whose number is not known here.
  const banded = numberText !== null || marks !== null;
  const disc = discCentre(token, field);
  // The disc stays on its slot: a plate that sits over it makes the token grow upward.
  const plateAbove = plate.side === 'above';

  return (
    <Tut
      id={token.tut}
      style={[
        styles.token,
        {
          left: disc.x - TOKEN_WIDTH / 2,
          top: disc.y - DISC / 2 - (plateAbove ? PLATE_HEIGHT + PLATE_GAP : 0),
          zIndex: selected ? 20 : 1,
        },
      ]}
    >
      <View
        {...(interactive ? press : null)}
        accessible
        accessibilityRole={interactive ? 'button' : 'text'}
        role={interactive ? 'button' : undefined}
        accessibilityLabel={
          token.accessibilityLabel ??
          (token.name === null
            ? t('squad.tokenEmptyA11y', { position: token.label })
            : hasNumber
              ? t('squad.tokenNumberedA11y', { position: token.label, name: token.name, number: numberText })
              : `${token.label}: ${token.name}`)
        }
        accessibilityState={{ selected }}
        {...chosenProps(selected, interactive)}
        accessibilityActions={props.onPress ? [{ name: 'activate' }] : undefined}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'activate') props.onPress?.(token.slotId);
        }}
        style={[styles.tokenBody, plateAbove ? styles.tokenBodyAbove : null]}
      >
        <View style={styles.discWrap}>
          <View
            style={[
              styles.disc,
              empty ? styles.discEmpty : styles.discFilled,
              banded ? styles.discNumbered : null,
            ]}
          >
            <Txt
              tone={empty ? 'white' : 'ink'}
              numberOfLines={1}
              style={[styles.discLabel, banded ? styles.discLabelRaised : null]}
            >
              {token.label}
            </Txt>
            {banded ? (
              <View style={styles.numberBand}>
                {numberText === null ? null : (
                  <Txt
                    variant="figureSm"
                    tone={hasNumber ? 'white' : 'frost'}
                    numberOfLines={1}
                    style={styles.numberText}
                  >
                    {numberText}
                  </Txt>
                )}
                {/* Left: who he marks, or a dot for other instructions. Right: he stays forward. */}
                {marks && (marks.man || marks.other) ? (
                  <View style={[styles.mark, styles.markLeft]}>
                    <InstructionMark kind={marks.man ? 'man' : 'other'} size={MARK_SIZE} pad={MARK_PAD} />
                  </View>
                ) : null}
                {marks?.forward ? (
                  <View style={[styles.mark, styles.markRight]}>
                    <InstructionMark kind="forward" size={MARK_SIZE} pad={MARK_PAD} />
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        </View>
        <View
          style={[
            styles.plateRow,
            plateAbove ? styles.plateRowAbove : null,
            { width: plate.left + plate.right, left: (plate.right - plate.left) / 2 },
          ]}
        >
          <View style={[styles.plateSpace, { flexBasis: Math.max(0, plate.left - plate.right) }]} />
          <View style={[styles.plate, selected ? styles.plateSelected : null]}>
            <Txt
              variant="micro"
              tone={selected ? 'deep' : empty ? 'frost' : 'white'}
              numberOfLines={1}
              style={styles.plateText}
            >
              {token.name ?? t('squad.empty')}
            </Txt>
          </View>
          <View style={[styles.plateSpace, { flexBasis: Math.max(0, plate.right - plate.left) }]} />
        </View>
      </View>
    </Tut>
  );
});

export function LineupPitch({
  tokens,
  height,
  selectedSlotId,
  onPressToken,
  children,
}: LineupPitchProps) {
  const [width, setWidth] = useState(0);

  function handleLayout(event: LayoutChangeEvent) {
    const next = event.nativeEvent.layout.width;
    if (Math.abs(next - width) > 0.5) setWidth(next);
  }

  const field = useMemo<Field>(
    () => ({
      left: INSET_X,
      top: INSET_Y,
      width: Math.max(0, width - INSET_X * 2),
      height: Math.max(0, height - INSET_Y * 2),
    }),
    [height, width],
  );

  // Tokens nearer the own goal are drawn later, so they sit over the name plates behind them.
  const ordered = useMemo(() => [...tokens].sort((a, b) => a.y - b.y), [tokens]);

  const plates = useMemo(
    () => placeLineupPlates(tokens.map((token) => ({ slotId: token.slotId, ...discCentre(token, field) })), width),
    [field, tokens, width],
  );
  const ringed = tokens.find((token) => token.slotId === selectedSlotId);
  const ringCentre = ringed ? discCentre(ringed, field) : null;

  return (
    <View onLayout={handleLayout} style={[styles.pitch, { height }]}>
      {width > 0 ? (
        <>
          <PitchMarkings width={width} height={height} field={field} />
          {children}
          {/* Under every token: the ring may pass behind a neighbour, it never covers his name or his number. */}
          {ringCentre ? (
            <View
              style={[
                styles.ring,
                styles.ringUnder,
                { left: ringCentre.x - DISC / 2 - RING_REACH, top: ringCentre.y - DISC / 2 - RING_REACH },
              ]}
            />
          ) : null}
          {ordered.map((token) => (
            <Token
              key={token.slotId}
              token={token}
              field={field}
              plate={plates[token.slotId]}
              selected={token.slotId === selectedSlotId}
              onPress={onPressToken}
            />
          ))}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pitch: { alignSelf: 'stretch', backgroundColor: color.grassDark },
  markings: { position: 'absolute', left: 0, top: 0 },
  token: { position: 'absolute', width: TOKEN_WIDTH, height: TOKEN_HEIGHT },
  tokenBody: { flex: 1, alignItems: 'center' },
  // The plate over the disc: the disc keeps its place at the foot of the token.
  tokenBodyAbove: { flexDirection: 'column-reverse' },
  discWrap: { width: DISC, height: DISC },
  ring: {
    position: 'absolute',
    width: DISC + RING_REACH * 2,
    height: DISC + RING_REACH * 2,
    borderRadius: DISC / 2 + RING_REACH,
    borderWidth: 3,
    borderColor: color.white,
  },
  ringUnder: { pointerEvents: 'none' },
  disc: {
    width: DISC,
    height: DISC,
    borderRadius: DISC / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Cyan sits close to the grass: a thin ink edge keeps the disc crisp.
  discFilled: { backgroundColor: color.blue, borderWidth: DISC_EDGE, borderColor: color.deep },
  discEmpty: {
    backgroundColor: color.scrim,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: color.white,
  },
  discLabel: { fontFamily: font.figure, fontSize: 14, lineHeight: 17 },
  // The round disc cuts the corners of the number band, as a shirt on the match pitch cuts its pattern.
  discNumbered: { overflow: 'hidden' },
  // The role moves up into the cyan part: the widest ones (CDM, CAM) still clear the rim.
  discLabelRaised: { marginBottom: NUMBER_BAND - 1 },
  numberBand: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: NUMBER_BAND,
    alignItems: 'center',
    backgroundColor: color.deep,
  },
  // The figures of the match pitch at its size on a phone (12 points), white on ink. Lifted so
  // the widest pair (44) stays inside the curve of the rim.
  numberText: { fontSize: 12, lineHeight: 15, marginTop: -1.5 },
  mark: { position: 'absolute', top: MARK_INSET_Y, pointerEvents: 'none' },
  markLeft: { left: MARK_INSET_X },
  markRight: { right: MARK_INSET_X },
  // The room the plate has to the left and to the right of its disc (lineupPitchLayout).
  plateRow: { flexDirection: 'row', marginTop: PLATE_GAP, height: PLATE_HEIGHT },
  plateRowAbove: { marginTop: 0, marginBottom: PLATE_GAP },
  // One on each side: they keep the plate centred on the disc while it fits, and give way
  // on the side with room when it does not (plateSpan in lineupPitchLayout says the same).
  plateSpace: { flexGrow: 1, flexShrink: 1 },
  plate: {
    flexShrink: 0,
    maxWidth: '100%',
    paddingHorizontal: 4,
    justifyContent: 'center',
    backgroundColor: color.scrim,
  },
  plateSelected: { backgroundColor: color.white },
  plateText: { lineHeight: PLATE_HEIGHT },
});
