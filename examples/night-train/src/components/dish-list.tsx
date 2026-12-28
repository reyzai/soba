import type { JSX } from 'react';

import type { DishId } from '#src/breakfast.ts';

import { DISH_NAMES, DISHES } from '#src/breakfast.ts';
import { translate } from '#src/messages.ts';

interface DishListProps {
  readonly dishes: readonly DishId[];
  readonly onToggle: (dish: DishId) => void;
}

export function DishList({ dishes, onToggle }: DishListProps): JSX.Element {
  return (
    <ul className="grid grid-cols-2 gap-3 xl:grid-cols-1">
      {DISHES.map((dish) => {
        const isOnTray = dishes.includes(dish);

        return (
          <li key={dish}>
            <button
              aria-pressed={isOnTray}
              className={`flex min-h-14 w-full items-center justify-between gap-2 rounded-2xl border-2 px-4 py-2 text-left text-lg font-medium outline-offset-2 outline-action focus-visible:outline-2 ${
                isOnTray
                  ? 'border-action bg-action text-on-action'
                  : 'border-quiet bg-panel hover:border-ink'
              }`}
              onClick={() => {
                onToggle(dish);
              }}
              type="button"
            >
              {translate(DISH_NAMES[dish])}

              <span
                className={`size-3 shrink-0 rounded-full ${isOnTray ? 'bg-current' : 'border-2 border-quiet'}`}
              />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
