import type { Rect, XYPosition } from '@xyflow/react';

import { FLOW_COLUMN_GAP, FLOW_ROW_GAP } from './place-flow.ts';

// A step over a column runs above the names of its row, and a step back over one runs a little higher.
const LANE_HEIGHT = 370;
const BACK_LANE_HEIGHT = 410;

// A step back uses this part of the edge of a card, because the other steps use the middle.
const BACK_SHIFT = 0.2;

// The branches of a card share one trunk, and the steps back have a lane of their own between it and the
// card. Both are this far from the card. A line is level or upright where it meets the other one, so they
// cross at a right angle.
const TRUNK_DISTANCE = 250;
const BACK_DISTANCE = 130;

// The part of the canvas over which a step turns into a trunk and out of it, and how round it turns.
const BEND_HEIGHT = 260;
const BEND_PULL = 0.65;

// The level part of a branch ends at the next card, and the middle of its text counts from the card before
// it. A step back is level until it is past the trunk.
const BRANCH_LENGTH = 220;
const BRANCH_LABEL_DISTANCE = 350;
const PAST_TRUNK_DISTANCE = 220;

// How far a step between two cards of one column goes into the gap beside them.
const TURN_DEPTH = 0.6;

// The last part of a line is level, so the head of the arrow sits on a straight piece also at the smallest
// zoom, where the head is as long as 70 units of the canvas.
const LEVEL_LENGTH = 80;

// How far each end of an S pulls it level, as a part of its width. More gives a steep S rounder bends.
const PULL = 0.75;

// The room between a text and the cards beside it.
const LABEL_MARGIN = 28;

// Half of a text with a small gap, and the same with the 28 pixels of a name. Both keep their size on the
// screen, so a text over a column has room only from some zoom on.
const HALF_LABEL_PX = 16;
const NAME_AND_HALF_LABEL_PX = 44;

// The places of a text on its line, the best one first.
const MIDDLE = 0.5;
const NEAR_START = 0.3;
const NEAR_END = 0.7;
const LABEL_PARTS = [MIDDLE, NEAR_START, NEAR_END] as const;

// Three texts have room on one lane, each on a part of this length.
const LANE_LABEL_LENGTH = 0.32;
const LANE_START = 0.17;
const LANE_END = 0.83;
const LANE_LABEL_PARTS = [MIDDLE, LANE_START, LANE_END] as const;

type CubicBezier = readonly [
  start: XYPosition,
  startPull: XYPosition,
  endPull: XYPosition,
  end: XYPosition,
];

// A place on the edge of a card.
export interface StepEnd extends XYPosition {
  readonly side: 'left' | 'right';
}

interface StepEnds {
  readonly end: StepEnd;
  readonly start: StepEnd;
}

interface StepLabel extends XYPosition {
  // Under this zoom the text would cover a card or a name.
  readonly smallestZoom: number;
  // The room for the text around its middle. A text that needs more room does not show.
  readonly width: number;
}

export interface StepRoute extends StepEnds {
  readonly label: StepLabel;
  readonly path: string;
}

function findEnd({ height, width, x, y }: Rect, side: StepEnd['side'], shift = 0): StepEnd {
  return { side, x: side === 'left' ? x : x + width, y: y + height * (MIDDLE + shift) };
}

function findLevelStart({ side, x, y }: StepEnd): XYPosition {
  return { x: side === 'left' ? x - LEVEL_LENGTH : x + LEVEL_LENGTH, y };
}

function interpolatePoint(one: XYPosition, other: XYPosition, part: number): XYPosition {
  return { x: one.x + (other.x - one.x) * part, y: one.y + (other.y - one.y) * part };
}

function findCurvePoint([start, startPull, endPull, end]: CubicBezier, part: number): XYPosition {
  const first = interpolatePoint(start, startPull, part);
  const second = interpolatePoint(startPull, endPull, part);
  const third = interpolatePoint(endPull, end, part);

  return interpolatePoint(
    interpolatePoint(first, second, part),
    interpolatePoint(second, third, part),
    part,
  );
}

// One calm S, level at both ends.
function toSCurve(start: XYPosition, end: XYPosition): CubicBezier {
  const pull = (end.x - start.x) * PULL;

  return [start, { x: start.x + pull, y: start.y }, { x: end.x - pull, y: end.y }, end];
}

// A round corner from one point to another.
function toBend(start: XYPosition, corner: XYPosition, end: XYPosition): CubicBezier {
  return [
    start,
    interpolatePoint(start, corner, BEND_PULL),
    interpolatePoint(end, corner, BEND_PULL),
    end,
  ];
}

// The curves, with a straight line to each one and to the end.
function toPath({ end, start }: StepEnds, curves: readonly CubicBezier[]): string {
  const commands = curves.map(([curveStart, ...points]) => {
    const curve = points.map(({ x, y }) => `${x} ${y}`).join(' ');

    return `L ${curveStart.x} ${curveStart.y} C ${curve}`;
  });

  return [`M ${start.x} ${start.y}`, ...commands, `H ${end.x}`].join(' ');
}

// A text with its middle at this point, in the gap that starts at `gapLeft`.
function toGapLabel({ x, y }: XYPosition, gapLeft: number): StepLabel {
  const room = Math.min(x - gapLeft, gapLeft + FLOW_COLUMN_GAP - x) - LABEL_MARGIN;

  return { smallestZoom: 0, width: room + room, x, y };
}

// A step inside the gap that starts at `gapLeft`.
function toGapRoutes(ends: StepEnds, curve: CubicBezier, gapLeft: number): readonly StepRoute[] {
  const path = toPath(ends, [curve]);

  return LABEL_PARTS.map((part) => ({
    end: ends.end,
    label: toGapLabel(findCurvePoint(curve, part), gapLeft),
    path,
    start: ends.start,
  }));
}

// From one level to another along an upright line at `x`.
function toTurns(start: XYPosition, x: number, end: XYPosition): readonly CubicBezier[] {
  const direction = Math.sign(end.y - start.y);
  const height = Math.min(BEND_HEIGHT, Math.abs(end.y - start.y) / 2);

  return [
    toBend(start, { x, y: start.y }, { x, y: start.y + direction * height }),
    toBend({ x, y: end.y - direction * height }, { x, y: end.y }, end),
  ];
}

interface Trunk {
  // Where the line leaves the level of its first card, and where it is level again.
  readonly bendEnd: number;
  readonly bendStart: number;
  readonly gapLeft: number;
  readonly x: number;
}

// Level out of one card, along a trunk, and level into the other card.
function toTrunkRoutes(ends: StepEnds, trunk: Trunk): readonly StepRoute[] {
  const { end, start } = ends;
  const { bendEnd, bendStart, gapLeft, x } = trunk;
  const path = toPath(ends, toTurns({ x: bendStart, y: start.y }, x, { x: bendEnd, y: end.y }));

  const labelPoints = [
    { x: gapLeft + BRANCH_LABEL_DISTANCE, y: end.side === 'left' ? end.y : start.y },
    ...LABEL_PARTS.map((part) => interpolatePoint({ x, y: start.y }, { x, y: end.y }, part)),
  ];

  return labelPoints.map((point) => ({ end, label: toGapLabel(point, gapLeft), path, start }));
}

// The places of a text on a lane over one or more columns, above the row that starts at `rowTop`.
function toLaneLabels({ end, start }: StepEnds, laneHeight: number, rowTop: number): StepLabel[] {
  const gap = Math.sign(end.x - start.x) * FLOW_COLUMN_GAP;
  const laneStart = start.x + gap;
  const length = end.x - gap - laneStart;

  const smallestZoom = Math.max(
    NAME_AND_HALF_LABEL_PX / laneHeight,
    HALF_LABEL_PX / (FLOW_ROW_GAP - laneHeight),
  );

  return LANE_LABEL_PARTS.map((part) => ({
    smallestZoom,
    width: Math.abs(length) * LANE_LABEL_LENGTH,
    x: laneStart + length * part,
    y: rowTop - laneHeight,
  }));
}

// Over one or more columns: up in the gap beside its card, level, and down in the last gap.
function toForwardLaneRoutes(ends: StepEnds, rowTop: number): readonly StepRoute[] {
  const { end, start } = ends;
  const y = rowTop - LANE_HEIGHT;

  const path = toPath(ends, [
    toSCurve(start, { x: start.x + FLOW_COLUMN_GAP, y }),
    toSCurve({ x: end.x - FLOW_COLUMN_GAP, y }, findLevelStart(end)),
  ]);

  return toLaneLabels(ends, LANE_HEIGHT, rowTop).map((label) => ({ end, label, path, start }));
}

// The same back. It is upright only between a card and the trunk beside it, so it crosses each trunk level.
function toBackLaneRoutes(ends: StepEnds, rowTop: number): readonly StepRoute[] {
  const { end, start } = ends;
  const y = rowTop - BACK_LANE_HEIGHT;

  const path = toPath(ends, [
    ...toTurns(findLevelStart(start), start.x - BACK_DISTANCE, {
      x: start.x - PAST_TRUNK_DISTANCE,
      y,
    }),
    ...toTurns({ x: end.x + PAST_TRUNK_DISTANCE, y }, end.x + BACK_DISTANCE, findLevelStart(end)),
  ]);

  return toLaneLabels(ends, BACK_LANE_HEIGHT, rowTop).map((label) => ({ end, label, path, start }));
}

function toForwardRoutes(from: Rect, to: Rect): readonly StepRoute[] {
  const ends = { end: findEnd(to, 'left'), start: findEnd(from, 'right') };
  const { end, start } = ends;

  if (end.x - start.x > FLOW_COLUMN_GAP) {
    return toForwardLaneRoutes(ends, from.y);
  }

  return end.y === start.y
    ? toGapRoutes(ends, toSCurve(start, findLevelStart(end)), start.x)
    : toTrunkRoutes(ends, {
        bendEnd: end.x - BRANCH_LENGTH,
        bendStart: start.x + BACK_DISTANCE,
        gapLeft: start.x,
        x: start.x + TRUNK_DISTANCE,
      });
}

// Out into the gap before the column, and in again.
function toColumnRoutes(from: Rect, to: Rect): readonly StepRoute[] {
  const shift = to.y < from.y ? BACK_SHIFT : -BACK_SHIFT;
  const ends = { end: findEnd(to, 'left', shift), start: findEnd(from, 'left', -shift) };
  const { end, start } = ends;
  const x = from.x - FLOW_COLUMN_GAP * TURN_DEPTH;

  return toGapRoutes(
    ends,
    [start, { x, y: start.y }, { x, y: end.y }, findLevelStart(end)],
    from.x - FLOW_COLUMN_GAP,
  );
}

function toBackRoutes(from: Rect, to: Rect): readonly StepRoute[] {
  if (from.x - to.x - to.width > FLOW_COLUMN_GAP) {
    // It comes to a card in a higher row from below.
    const endShift = to.y < from.y ? BACK_SHIFT : -BACK_SHIFT;

    return toBackLaneRoutes(
      { end: findEnd(to, 'right', endShift), start: findEnd(from, 'left', -BACK_SHIFT) },
      from.y,
    );
  }

  // Beside the step that led here, and on the side of it where no other step is.
  const shift = to.y > from.y ? -BACK_SHIFT : BACK_SHIFT;
  const ends = { end: findEnd(to, 'right', shift), start: findEnd(from, 'left', shift) };
  const { end, start } = ends;

  return end.y === start.y
    ? toGapRoutes(ends, toSCurve(start, findLevelStart(end)), end.x)
    : toTrunkRoutes(ends, {
        bendEnd: end.x + LEVEL_LENGTH,
        bendStart: end.x + PAST_TRUNK_DISTANCE,
        gapLeft: end.x,
        x: end.x + BACK_DISTANCE,
      });
}

// The ways that a step can go from one card to another, the best one first. They differ in the place of
// the text, so two steps that meet can keep their texts apart.
export function toStepRoutes(from: Rect, to: Rect): readonly StepRoute[] {
  if (to.x === from.x) {
    return toColumnRoutes(from, to);
  }

  return to.x > from.x ? toForwardRoutes(from, to) : toBackRoutes(from, to);
}
