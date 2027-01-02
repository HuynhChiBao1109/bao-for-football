/**
 * The lineup board: a portrait pitch, attacking upward, own goalkeeper at the
 * bottom, with one token per slot. Read-only by default; with `onMove` a token
 * can be held and dragged to move its slot.
 *
 * Coordinates are the web's: x 0-100 across, y 0-100 goal to goal.
 */
import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { PanResponder, Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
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
import { LINEUP_ZONE_LABELS, LINEUP_ZONE_LINES } from '@/lib/formations';
import { shirtNumberLabel } from '@/lib/kit';
import type { InstructionMarks } from '@/lib/playerInstructions';
import { color, font } from '@/theme';
import { Tut } from '@/tutorial/targets';
import { hapticImpact, hapticTap, Txt } from '@/ui';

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
  /** The slot being dragged: drawn on top, with the zone map behind it. */
  movingSlotId?: string | null;
  onPressToken?: (slotId: string) => void;
  /** Hold-and-drag. x and y are raw pitch coordinates: the caller clamps them. */
  onMoveStart?: (slotId: string) => void;
  onMove?: (slotId: string, x: number, y: number) => void;
  onMoveEnd?: (slotId: string) => void;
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

const HOLD_MS = 190;
const TAP_SLOP = 8;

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

/** Where each role lives, shown while a slot is being dragged. */
function ZoneMap({ width, height, field }: { width: number; height: number; field: Field }) {
  const px = (x: number) => field.left + (x / 100) * field.width;
  const py = (y: number) => field.top + (y / 100) * field.height;
  return (
    <View style={styles.zoneMap}>
      <Svg width={width} height={height}>
        {LINEUP_ZONE_LINES.map((zone, index) => (
          <Line
            key={index}
            x1={px(zone.x1)}
            y1={py(zone.y1)}
            x2={px(zone.x2)}
            y2={py(zone.y2)}
            stroke={color.white}
            strokeOpacity={0.55}
            strokeWidth={1}
            strokeDasharray="5 5"
          />
        ))}
      </Svg>
      {LINEUP_ZONE_LABELS.map((zone) => (
        <Txt
          key={zone.label}
          variant="micro"
          tone="white"
          center
          numberOfLines={1}
          style={[styles.zoneLabel, { left: px(zone.x) - 55, top: py(zone.y) - 7 }]}
        >
          {zone.label}
        </Txt>
      ))}
    </View>
  );
}

type TokenProps = {
  token: PitchToken;
  field: Field;
  /** Where the name plate goes, so that it meets no other token (lineupPitchLayout). */
  plate: PlatePlace;
  selected: boolean;
  moving: boolean;
  onPress?: (slotId: string) => void;
  onMoveStart?: (slotId: string) => void;
  onMove?: (slotId: string, x: number, y: number) => void;
  onMoveEnd?: (slotId: string) => void;
};

const Token = memo(function Token(props: TokenProps) {
  // Memoised: it reads the language itself, so a change of language draws it again.
  const t = useT();
  const { token, field, plate, selected, moving } = props;
  const latest = useRef(props);
  latest.current = props;

  const gesture = useRef({
    timer: null as ReturnType<typeof setTimeout> | null,
    dragging: false,
    cancelled: false,
    dx: 0,
    dy: 0,
    baseDx: 0,
    baseDy: 0,
    originX: 0,
    originY: 0,
  }).current;

  const responder = useMemo(() => {
    function clearTimer() {
      if (gesture.timer) clearTimeout(gesture.timer);
      gesture.timer = null;
    }

    function startDrag() {
      gesture.timer = null;
      if (gesture.cancelled) return;
      const now = latest.current;
      gesture.dragging = true;
      gesture.baseDx = gesture.dx;
      gesture.baseDy = gesture.dy;
      gesture.originX = now.token.x;
      gesture.originY = now.token.y;
      hapticImpact();
      now.onMoveStart?.(now.token.slotId);
    }

    function endDrag() {
      if (!gesture.dragging) return;
      gesture.dragging = false;
      latest.current.onMoveEnd?.(latest.current.token.slotId);
    }

    return PanResponder.create({
      onStartShouldSetPanResponder: () => Boolean(latest.current.onPress || latest.current.onMove),
      // Before the hold completes the page may still scroll under the finger.
      onShouldBlockNativeResponder: () => false,
      onPanResponderTerminationRequest: () => !gesture.dragging,
      onPanResponderGrant: () => {
        clearTimer();
        gesture.dragging = false;
        gesture.cancelled = false;
        gesture.dx = 0;
        gesture.dy = 0;
        if (latest.current.onMove) gesture.timer = setTimeout(startDrag, HOLD_MS);
      },
      onPanResponderMove: (_event, state) => {
        gesture.dx = state.dx;
        gesture.dy = state.dy;
        if (gesture.dragging) {
          const now = latest.current;
          if (now.field.width <= 0 || now.field.height <= 0) return;
          now.onMove?.(
            now.token.slotId,
            gesture.originX + ((state.dx - gesture.baseDx) / now.field.width) * 100,
            gesture.originY + ((state.dy - gesture.baseDy) / now.field.height) * 100,
          );
          return;
        }
        if (!gesture.cancelled && (Math.abs(state.dx) > TAP_SLOP || Math.abs(state.dy) > TAP_SLOP)) {
          gesture.cancelled = true;
          clearTimer();
        }
      },
      onPanResponderRelease: () => {
        clearTimer();
        if (gesture.dragging) {
          endDrag();
          return;
        }
        if (gesture.cancelled) return;
        const now = latest.current;
        if (now.onPress) {
          hapticTap();
          now.onPress(now.token.slotId);
        }
      },
      onPanResponderTerminate: () => {
        clearTimer();
        gesture.cancelled = true;
        endDrag();
      },
    });
  }, [gesture]);

  useEffect(
    () => () => {
      if (gesture.timer) clearTimeout(gesture.timer);
    },
    [gesture],
  );

  const empty = token.name === null;
  // The dash for a player without a number; null where there is no player or no number is known.
  const numberText = empty || token.number === undefined ? null : shirtNumberLabel(token.number);
  const hasNumber = numberText !== null && numberText !== NO_NUMBER;
  const marks = empty ? null : (token.marks ?? null);
  // The band is there for the number, or for the marks of a player whose number is not known here.
  const banded = numberText !== null || marks !== null;
  const interactive = Boolean(props.onPress || props.onMove);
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
          zIndex: moving ? 30 : selected ? 20 : 1,
        },
      ]}
    >
      <View
        {...(interactive ? responder.panHandlers : null)}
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
        style={[styles.tokenBody, plateAbove ? styles.tokenBodyAbove : null, moving ? styles.tokenMoving : null]}
      >
        <View style={styles.discWrap}>
          {/* At rest the ring is drawn by the pitch, under every token; a dragged token carries its own. */}
          {selected && moving ? <View style={[styles.ring, styles.ringOwn]} /> : null}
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
  movingSlotId,
  onPressToken,
  onMoveStart,
  onMove,
  onMoveEnd,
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
  const showZones = Boolean(movingSlotId) && movingSlotId !== 'gk';

  const plates = useMemo(
    () => placeLineupPlates(tokens.map((token) => ({ slotId: token.slotId, ...discCentre(token, field) })), width),
    [field, tokens, width],
  );
  // While a token is dragged no plate makes way for it: they settle when it is dropped.
  const settledPlates = useRef(plates);
  if (!movingSlotId) settledPlates.current = plates;
  const ringed = movingSlotId ? undefined : tokens.find((token) => token.slotId === selectedSlotId);
  const ringCentre = ringed ? discCentre(ringed, field) : null;

  return (
    <View onLayout={handleLayout} style={[styles.pitch, { height }]}>
      {width > 0 ? (
        <>
          <PitchMarkings width={width} height={height} field={field} />
          {showZones ? <ZoneMap width={width} height={height} field={field} /> : null}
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
              plate={settledPlates.current[token.slotId] ?? plates[token.slotId]}
              selected={token.slotId === selectedSlotId}
              moving={token.slotId === movingSlotId}
              onPress={onPressToken}
              onMoveStart={onMoveStart}
              onMove={onMove}
              onMoveEnd={onMoveEnd}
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
  zoneMap: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, pointerEvents: 'none' },
  zoneLabel: { position: 'absolute', width: 110 },
  token: { position: 'absolute', width: TOKEN_WIDTH, height: TOKEN_HEIGHT },
  tokenBody: { flex: 1, alignItems: 'center' },
  // The plate over the disc: the disc keeps its place at the foot of the token.
  tokenBodyAbove: { flexDirection: 'column-reverse' },
  tokenMoving: { transform: [{ scale: 1.18 }] },
  discWrap: { width: DISC, height: DISC },
  ring: {
    position: 'absolute',
    width: DISC + RING_REACH * 2,
    height: DISC + RING_REACH * 2,
    borderRadius: DISC / 2 + RING_REACH,
    borderWidth: 3,
    borderColor: color.white,
  },
  ringOwn: { left: -RING_REACH, top: -RING_REACH },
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
