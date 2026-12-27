import type { Edge, EdgeProps } from '@xyflow/react';
import type { JSX } from 'react';

import { EdgeLabelRenderer } from '@xyflow/react';
import { cva } from 'class-variance-authority';
import { useId } from 'react';

import type { StepEnd, StepRoute } from './step-route.ts';

import { useStepEmphasis } from './highlight.ts';

// The line of a step with its two ends. A branch is weaker than the main way.
const stepVariants = cva(
  'fill-none motion-safe:transition-opacity motion-safe:delay-50 motion-safe:duration-150',
  {
    compoundVariants: [
      { className: 'opacity-55 contrast-more:opacity-100', emphasis: 'normal', isMain: false },
    ],

    variants: {
      emphasis: { highlighted: '', normal: '', quiet: 'opacity-20 contrast-more:opacity-50' },
      isMain: { false: '', true: '' },
    },
  },
);

// The box for the action. A capsule that is wider than the box wraps under it, and the box cuts it off. So
// a text goes away before it covers a card.
const stepLabelVariants = cva(
  'absolute flex h-8 flex-wrap items-center justify-center gap-y-2 overflow-clip text-xs font-medium whitespace-nowrap motion-safe:transition-opacity motion-safe:delay-50 motion-safe:duration-150',
  {
    variants: {
      emphasis: {
        highlighted: '',
        normal: '',
        quiet: 'opacity-70 contrast-more:opacity-100',
      },
    },
  },
);

interface StepData extends Record<string, unknown> {
  readonly action: string;
  readonly isMain: boolean;
  readonly route: StepRoute;
}

export type StepFlowEdge = Edge<StepData, 'step'>;

// Both ends are drawn for the right side of a card.
function toEndTransform({ side, x, y }: StepEnd): string {
  const direction = side === 'right' ? '1' : '-1';

  return `translate(${x}px, ${y}px) scale(calc(${direction} / var(--label-zoom)), calc(1 / var(--label-zoom)))`;
}

// The arrow from one state of a flow to the next, with what the person does on it. Its line, its ends and
// its text keep their size on the screen.
export function StepEdge(props: EdgeProps<StepFlowEdge>): JSX.Element | null {
  const { data, id, source, target } = props;
  const gradientId = useId();
  const emphasis = useStepEmphasis({ id, source, target });

  if (data === undefined) {
    return null;
  }

  const { action, isMain, route } = data;
  const { end, label, path, start } = route;
  const isHighlighted = emphasis === 'highlighted';
  // The tip of the head touches the card, so the middle of its line ends one pixel before it.
  const tipShift = `translateX(calc(${end.side === 'left' ? '-1px' : '1px'} / var(--label-zoom)))`;
  const strokeWidth = `calc(${isHighlighted ? '2px' : '1.5px'} / var(--label-zoom))`;

  return (
    <>
      {/* The line gets stronger towards its end, so its direction shows. */}
      <linearGradient
        gradientUnits="userSpaceOnUse"
        id={gradientId}
        x1={start.x}
        x2={end.x}
        y1={start.y}
        y2={end.y}
      >
        <stop style={{ stopColor: 'var(--step-start)' }} />
        <stop offset="1" style={{ stopColor: 'var(--step)' }} />
      </linearGradient>

      {/* The pointer needs more than the thin line. */}
      <path
        className="fill-none stroke-transparent"
        d={path}
        style={{ strokeWidth: 'calc(16px / var(--label-zoom))' }}
      />

      <g
        className={stepVariants({ emphasis, isMain })}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path
          d={path}
          stroke={`url(#${gradientId})`}
          style={{ strokeWidth, transform: tipShift }}
        />

        <path
          className="stroke-step"
          d="M 6.5 -4.5 L 1 0 L 6.5 4.5"
          strokeWidth={isHighlighted ? '2' : '1.5'}
          style={{ transform: toEndTransform(end) }}
        />

        {isHighlighted && (
          <path
            className="step-light"
            d={path}
            pathLength="1"
            style={{ strokeWidth: 'calc(3px / var(--label-zoom))', transform: tipShift }}
          />
        )}

        <circle className="fill-step" cx="3" r="3" style={{ transform: toEndTransform(start) }} />
      </g>

      <EdgeLabelRenderer>
        <span
          className={stepLabelVariants({ emphasis })}
          style={{
            transform: `translate(-50%, -50%) translate(${label.x}px, ${label.y}px) scale(calc(1 / var(--label-zoom)))`,
            // A part of the line shows on both sides of the text. Under the smallest zoom of the text, the
            // second value is below zero, so the box has no width.
            width: `min(${label.width}px * var(--label-zoom) - 24px, (var(--label-zoom) - ${label.smallestZoom}) * 99999px)`,
          }}
        >
          {/* It fills the first line of the box, so a capsule without room wraps out of view. */}
          <span className="h-full" />

          <span className="pointer-events-auto rounded-full bg-panel shadow-raised">
            <span className="block rounded-full bg-raised px-2.5 py-1">{action}</span>
          </span>
        </span>
      </EdgeLabelRenderer>
    </>
  );
}
