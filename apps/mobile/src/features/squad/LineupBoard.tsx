/**
 * The board the lineup is set on: a neon pitch seen from behind the own goal, with a card for
 * every slot. Hold a card and drag it to move its slot.
 *
 * Coordinates are the formations': x 0-100 across, y 0-100 goal to goal, attacking upward.
 */
import { memo, useMemo, useRef, type ReactNode } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Polygon, Polyline, Stop } from 'react-native-svg';
import { SquadCard, squadCardSize } from '@/components/SquadCard';
import { useHoldDrag } from '@/components/useHoldDrag';
import { LINEUP_ZONE_LABELS, LINEUP_ZONE_LINES } from '@/lib/formations';
import type { InstructionMarks } from '@/lib/playerInstructions';
import { color } from '@/theme';
import { Tut } from '@/tutorial/targets';
import type { UserPlayerCard } from '@/types';
import { Enter, Txt, useLoop, useReducedMotion } from '@/ui';
import { EASE_IN_OUT } from '@/ui/motion';

export type BoardToken = {
  slotId: string;
  /** The role written on the card. */
  label: string;
  x: number;
  y: number;
  card: UserPlayerCard | null;
  /** His short name, or the word for an empty slot. */
  name: string;
  /** 0 to 1: how much of his rating he keeps here. */
  fit: number;
  marks: InstructionMarks | null;
  tut?: string | string[];
  accessibilityLabel: string;
};

/** How much the far half is foreshortened: 0 is a plan seen from above. */
const DEPTH = 0.36;
/** The far goal line is narrower than the near one. */
const FAR = 0.84;
const NEAR = 1.1;
/** Where the field lies on the board (points from its top and bottom edge). */
const FIELD_TOP = 24;
const FIELD_BOTTOM = 22;
const CARD_WIDTH = 62;
const CARD_MIN = 46;
/** Below this he is out of place: his position is written in red and his links go dim. */
const GOOD_FIT = 0.88;
const MISFIT = 0.7;

type Point = { x: number; y: number };

/** The view from behind the goal, both ways. */
function createView(width: number, height: number) {
  const depth = Math.max(1, height - FIELD_TOP - FIELD_BOTTOM);
  // `down` is how far down the board a line lies, 0 to 1. The sides stay straight, as on a real pitch.
  const down = (y: number) => ((1 - DEPTH) * (y / 100)) / (1 - DEPTH * (y / 100));
  const spread = (at: number) => width * (FAR + (NEAR - FAR) * at);
  return {
    at: (x: number, y: number): Point => ({
      x: width / 2 + (x / 100 - 0.5) * spread(down(y)),
      y: FIELD_TOP + down(y) * depth,
    }),
    from: (point: Point): Point => {
      const at = (point.y - FIELD_TOP) / depth;
      return { x: ((point.x - width / 2) / spread(at) + 0.5) * 100, y: (at / (1 - DEPTH + DEPTH * at)) * 100 };
    },
  };
}

type View3D = ReturnType<typeof createView>;

/** The widest card with which no two cards cover each other. */
function cardWidthFor(centres: Point[], width: number) {
  const full = squadCardSize(CARD_WIDTH);
  let scale = Math.min(1, width / 390 + 0.04);
  for (let a = 0; a < centres.length; a += 1) {
    for (let b = a + 1; b < centres.length; b += 1) {
      const across = Math.abs(centres[a].x - centres[b].x) / (full.width + 3);
      const along = Math.abs(centres[a].y - centres[b].y) / (full.height - 3);
      scale = Math.min(scale, Math.max(across, along));
    }
  }
  return Math.round(Math.max(CARD_MIN, CARD_WIDTH * scale));
}

/**
 * Who stands next to whom: two players are linked when nobody is nearer to both of them than they
 * are to each other. It follows the shape by itself, also after a slot was dragged.
 */
function linksOf(centres: Point[]) {
  const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
  const links: [number, number][] = [];
  for (let a = 0; a < centres.length; a += 1) {
    for (let b = a + 1; b < centres.length; b += 1) {
      const gap = apart(centres[a], centres[b]);
      const between = centres.some(
        (other, index) =>
          index !== a && index !== b && apart(other, centres[a]) < gap && apart(other, centres[b]) < gap,
      );
      if (!between) links.push([a, b]);
    }
  }
  return links;
}

const Field = memo(function Field({ width, height }: { width: number; height: number }) {
  const view = createView(width, height);
  const path = (points: [number, number][]) =>
    points
      .map(([x, y]) => view.at(x, y))
      .map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`)
      .join(' ');
  const box = (left: number, top: number, right: number, bottom: number) =>
    path([[left, top], [right, top], [right, bottom], [left, bottom]]);
  const ring = path(
    Array.from({ length: 41 }, (_, index) => {
      const turn = (index / 40) * Math.PI * 2;
      return [50 + Math.cos(turn) * 13.5, 50 + Math.sin(turn) * 8.7] as [number, number];
    }),
  );
  const lines = [box(0, 0, 100, 100), box(20, 0, 80, 16), box(36, 0, 64, 5.5), box(20, 84, 80, 100), box(36, 94.5, 64, 100)];
  const middle = view.at(50, 50);
  const left = view.at(0, 50);
  const right = view.at(100, 50);

  return (
    <Svg width={width} height={height} style={styles.layer}>
      <Defs>
        <LinearGradient id="boardTurf" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color.blueWash} stopOpacity={0.9} />
          <Stop offset="0.5" stopColor={color.cyanDown} stopOpacity={0.62} />
          <Stop offset="1" stopColor={color.blueWash} stopOpacity={0.95} />
        </LinearGradient>
      </Defs>
      <Polygon points={box(0, 0, 100, 100)} fill={color.paper} />
      <Polygon points={box(0, 0, 100, 100)} fill="url(#boardTurf)" />
      {[0, 2, 4, 6, 8].map((stripe) => (
        <Polygon key={stripe} points={box(0, stripe * 10, 100, stripe * 10 + 10)} fill={color.cyan} fillOpacity={0.05} />
      ))}
      {/* Each line twice: a wide faint stroke is the light of the thin one. */}
      {[{ width: 7, opacity: 0.13 }, { width: 1.5, opacity: 0.75 }].map((pen) => (
        <Polygon key={pen.width} points={ring} fill="none" stroke={color.cyanInk} strokeWidth={pen.width} strokeOpacity={pen.opacity} />
      ))}
      {[{ width: 7, opacity: 0.13 }, { width: 1.5, opacity: 0.75 }].map((pen) =>
        lines.map((points) => (
          <Polygon
            key={`${pen.width}${points}`}
            points={points}
            fill="none"
            stroke={color.cyanInk}
            strokeWidth={pen.width}
            strokeOpacity={pen.opacity}
          />
        )),
      )}
      <Polyline points={`${left.x},${left.y} ${right.x},${right.y}`} stroke={color.cyanInk} strokeOpacity={0.75} strokeWidth={1.5} />
      <Circle cx={middle.x} cy={middle.y} r={2.5} fill={color.cyanInk} />
    </Svg>
  );
});

/** Where each role lives, shown while a card is being dragged. */
function ZoneMap({ width, height, view }: { width: number; height: number; view: View3D }) {
  return (
    <View style={styles.cover}>
      <Svg width={width} height={height}>
        {LINEUP_ZONE_LINES.map((zone, index) => {
          const from = view.at(zone.x1, zone.y1);
          const to = view.at(zone.x2, zone.y2);
          return (
            <Line
              key={index}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              stroke={color.white}
              strokeOpacity={0.55}
              strokeWidth={1}
              strokeDasharray="5 5"
            />
          );
        })}
      </Svg>
      {LINEUP_ZONE_LABELS.map((zone) => {
        const point = view.at(zone.x, zone.y);
        return (
          <Txt key={zone.label} variant="micro" tone="white" center numberOfLines={1} style={[styles.zone, { left: point.x - 55, top: point.y - 7 }]}>
            {zone.label}
          </Txt>
        );
      })}
    </View>
  );
}

/** The links breathe, so the team looks wired together. */
function Links({ width, height, tokens, centres }: { width: number; height: number; tokens: BoardToken[]; centres: Point[] }) {
  const still = useReducedMotion();
  const pulse = useLoop(still === false, 1700, { yoyo: true, easing: EASE_IN_OUT });
  return (
    <Animated.View
      style={[styles.cover, { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.55] }) }]}
    >
      <Svg width={width} height={height}>
        {linksOf(centres).map(([a, b]) => {
          const good = [tokens[a], tokens[b]].every((token) => token.card && token.fit >= GOOD_FIT);
          const ends = { x1: centres[a].x, y1: centres[a].y, x2: centres[b].x, y2: centres[b].y };
          const key = `${tokens[a].slotId}-${tokens[b].slotId}`;
          return good ? (
            [
              <Line key={`${key}light`} {...ends} stroke={color.cyan} strokeWidth={8} strokeOpacity={0.2} />,
              <Line key={key} {...ends} stroke={color.cyanInk} strokeWidth={2.5} />,
            ]
          ) : (
            <Line key={key} {...ends} stroke={color.ash} strokeWidth={1.5} strokeOpacity={0.55} strokeDasharray="4 5" />
          );
        })}
      </Svg>
    </Animated.View>
  );
}

type SlotCardProps = {
  token: BoardToken;
  centre: Point;
  width: number;
  order: number;
  selected: boolean;
  moving: boolean;
  onPress: (slotId: string) => void;
  onMoveStart: (slotId: string) => void;
  onDrag: (slotId: string, from: Point, dx: number, dy: number) => void;
  onMoveEnd: () => void;
};

/** What the web build reads as "chosen"; a phone takes `accessibilityState`. */
function chosenProps(selected: boolean): object {
  return Platform.OS === 'web' ? { 'aria-pressed': selected } : { 'aria-selected': selected };
}

const SlotCard = memo(function SlotCard({
  token,
  centre,
  width,
  order,
  selected,
  moving,
  onPress,
  onMoveStart,
  onDrag,
  onMoveEnd,
}: SlotCardProps) {
  const from = useRef(centre);
  const size = squadCardSize(width);
  const handlers = useHoldDrag({
    onPress: () => onPress(token.slotId),
    onStart: () => {
      from.current = centre;
      onMoveStart(token.slotId);
    },
    onDrag: (dx, dy) => onDrag(token.slotId, from.current, dx, dy),
    onEnd: onMoveEnd,
  });

  return (
    <Tut
      id={token.tut}
      style={{
        position: 'absolute',
        left: centre.x - size.width / 2,
        top: centre.y - size.height / 2,
        width: size.width,
        height: size.height,
        zIndex: moving ? 30 : selected ? 20 : 1,
      }}
    >
      <View
        {...handlers}
        accessible
        accessibilityRole="button"
        role="button"
        accessibilityLabel={token.accessibilityLabel}
        accessibilityState={{ selected }}
        {...chosenProps(selected)}
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'activate') onPress(token.slotId);
        }}
        style={moving ? styles.moving : null}
      >
        <Enter from="pop" delay={order * 35}>
          <SquadCard
            width={width}
            position={token.label}
            card={token.card}
            name={token.name}
            selected={selected}
            misfit={Boolean(token.card) && token.fit < MISFIT}
            marks={token.marks}
          />
        </Enter>
      </View>
    </Tut>
  );
});

type LineupBoardProps = {
  tokens: BoardToken[];
  width: number;
  height: number;
  selectedSlotId: string;
  /** The slot being dragged: drawn on top, with the zone map behind it. */
  movingSlotId: string | null;
  onPressToken: (slotId: string) => void;
  onMoveStart: (slotId: string) => void;
  /** x and y are raw pitch coordinates: the caller clamps them. */
  onMove: (slotId: string, x: number, y: number) => void;
  onMoveEnd: () => void;
  /** Lies on the pitch, under the cards. */
  children?: ReactNode;
};

export function LineupBoard({
  tokens,
  width,
  height,
  selectedSlotId,
  movingSlotId,
  onPressToken,
  onMoveStart,
  onMove,
  onMoveEnd,
  children,
}: LineupBoardProps) {
  const view = useMemo(() => createView(width, height), [height, width]);
  const centres = useMemo(() => tokens.map((token) => view.at(token.x, token.y)), [tokens, view]);
  // While a card is dragged the others keep their size: they settle when it is dropped.
  const fitted = useMemo(() => cardWidthFor(centres, width), [centres, width]);
  const settled = useRef(fitted);
  if (!movingSlotId) settled.current = fitted;
  const cardWidth = settled.current;
  const half = cardWidth / 2 + 3;

  const drag = useRef((slotId: string, from: Point, dx: number, dy: number) => {
    void [slotId, from, dx, dy];
  });
  drag.current = (slotId, from, dx, dy) => {
    const point = view.from({ x: from.x + dx, y: from.y + dy });
    onMove(slotId, point.x, point.y);
  };
  const handleDrag = useRef((slotId: string, from: Point, dx: number, dy: number) =>
    drag.current(slotId, from, dx, dy),
  ).current;

  // Cards nearer the own goal are drawn later, over the ones behind them.
  const ordered = useMemo(
    () => tokens.map((token, index) => ({ token, index })).sort((a, b) => a.token.y - b.token.y),
    [tokens],
  );

  return (
    <View style={{ width, height }}>
      <Field width={width} height={height} />
      {movingSlotId && movingSlotId !== 'gk' ? <ZoneMap width={width} height={height} view={view} /> : null}
      <Links width={width} height={height} tokens={tokens} centres={centres} />
      {children}
      {ordered.map(({ token, index }, order) => {
        const centre = centres[index];
        return (
          <SlotCard
            key={token.slotId}
            token={token}
            centre={{ x: Math.min(width - half, Math.max(half, centre.x)), y: centre.y }}
            width={cardWidth}
            order={order}
            selected={token.slotId === selectedSlotId}
            moving={token.slotId === movingSlotId}
            onPress={onPressToken}
            onMoveStart={onMoveStart}
            onDrag={handleDrag}
            onMoveEnd={onMoveEnd}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', left: 0, top: 0 },
  cover: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, pointerEvents: 'none' },
  zone: { position: 'absolute', width: 110 },
  moving: { transform: [{ scale: 1.14 }] },
});
