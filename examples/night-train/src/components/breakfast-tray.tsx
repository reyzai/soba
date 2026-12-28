import type { JSX } from 'react';

import type { DishId } from '#src/breakfast.ts';

interface BreakfastTrayProps {
  readonly dishes: readonly DishId[];
}

/** The tray from above. A dish stands on it as soon as a person picks it. */
export function BreakfastTray({ dishes }: BreakfastTrayProps): JSX.Element {
  return (
    <svg aria-hidden="true" className="h-auto w-full" fill="none" viewBox="0 0 640 440">
      <rect className="fill-gasket/25" height="420" rx="56" width="620" x="10" y="18" />
      <rect className="fill-tray" height="420" rx="56" width="620" x="10" y="4" />

      <rect
        className="stroke-tray-line"
        height="384"
        rx="40"
        strokeWidth="4"
        width="584"
        x="28"
        y="22"
      />

      <path className="fill-linen" d="M52 72h84v284H52z" />

      <path
        className="fill-signal"
        d="M52 88h84v7H52zM52 104h84v3H52zM52 333h84v7H52zM52 321h84v3H52z"
      />

      <path
        className="fill-cutlery"
        d="M74 138h5v44h6v-44h5v44h6v-44h5v48q0 13-9 16v90q0 8-5 8t-5-8v-90q-8-3-8-16zM114 138q10 10 10 46v28h-6v80q0 8-4 8t-4-8V142q0-6 4-4z"
      />

      <circle className="fill-linen" cx="300" cy="246" r="118" />
      <circle className="stroke-tray-line/50" cx="300" cy="246" r="88" strokeWidth="3" />

      {dishes.includes('croissant') && (
        <g>
          <path
            className="fill-crust"
            d="M218 262c-6-52 34-92 84-92s88 38 84 90c-1 16-20 20-27 7-11-21-30-33-57-33s-46 13-57 34c-7 12-26 10-27-6z"
          />

          <path
            className="stroke-crust-dark"
            d="M252 194c4 14 14 28 26 40M282 172c0 20 6 42 14 60M324 173c-2 20-8 40-18 60M354 194c-6 16-16 28-30 40M227 222c10 10 20 22 26 38M378 224c-10 10-20 22-26 36"
            strokeLinecap="round"
            strokeWidth="5"
          />
        </g>
      )}

      {dishes.includes('cheese') && (
        <g>
          <path className="fill-crust" d="M236 288l92-34 8 58z" />
          <path className="fill-lamp" d="M232 280l92-34 8 48z" />

          <path
            className="fill-crust"
            d="M268 276a7 7 0 1 0 14 0 7 7 0 1 0-14 0M300 266a9 9 0 1 0 18 0 9 9 0 1 0-18 0"
          />
        </g>
      )}

      {dishes.includes('coffee') && (
        <g>
          <circle className="fill-linen" cx="502" cy="126" r="76" />
          <circle className="stroke-tray-line/50" cx="502" cy="126" r="62" strokeWidth="3" />

          <path
            className="stroke-frame"
            d="M544 160l26 22"
            strokeLinecap="round"
            strokeWidth="14"
          />

          <circle className="fill-frame" cx="502" cy="126" r="50" />
          <circle className="fill-coffee" cx="502" cy="126" r="40" />

          <path
            className="fill-crust"
            d="M502 150c-22-12-26-28-14-34 7-3 12 1 14 6 2-5 7-9 14-6 12 6 8 22-14 34z"
          />
        </g>
      )}

      {dishes.includes('juice') && (
        <g>
          <circle className="fill-linen" cx="374" cy="86" r="42" />
          <circle className="fill-dusk" cx="374" cy="86" r="34" />

          <path
            className="stroke-linen"
            d="M350 80a26 26 0 0 1 20-19"
            strokeLinecap="round"
            strokeWidth="5"
          />
        </g>
      )}

      {dishes.includes('egg') && (
        <g>
          <circle className="fill-frame" cx="196" cy="98" r="40" />
          <ellipse className="fill-linen" cx="196" cy="98" rx="24" ry="29" />
          <ellipse className="fill-dawn" cx="196" cy="98" rx="16" ry="20" />
        </g>
      )}

      {dishes.includes('berries') && (
        <g>
          <circle className="fill-frame" cx="516" cy="312" r="70" />
          <circle className="fill-linen" cx="516" cy="312" r="58" />

          <path
            className="fill-signal"
            d="M480 300a13 13 0 1 0 26 0 13 13 0 1 0-26 0M516 334a13 13 0 1 0 26 0 13 13 0 1 0-26 0M524 288a12 12 0 1 0 24 0 12 12 0 1 0-24 0"
          />

          <path
            className="fill-deep"
            d="M506 312a9 9 0 1 0 18 0 9 9 0 1 0-18 0M494 334a9 9 0 1 0 18 0 9 9 0 1 0-18 0M506 280a9 9 0 1 0 18 0 9 9 0 1 0-18 0M542 314a9 9 0 1 0 18 0 9 9 0 1 0-18 0"
          />
        </g>
      )}
    </svg>
  );
}
