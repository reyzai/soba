import type { JSX } from 'react';

import { useState } from 'react';

import type { DishId } from '#src/breakfast.ts';

import { DISH_NAMES } from '#src/breakfast.ts';
import { ActionButton } from '#src/components/action-button.tsx';
import { BreakfastTray } from '#src/components/breakfast-tray.tsx';
import { DishList } from '#src/components/dish-list.tsx';
import { PageHeader } from '#src/components/page-header.tsx';
import { translate } from '#src/messages.ts';

interface BreakfastPageProps {
  readonly initialDishes: readonly DishId[];
  readonly isOrdered?: boolean;
}

export function BreakfastPage({
  initialDishes,
  isOrdered = false,
}: BreakfastPageProps): JSX.Element {
  const [dishes, setDishes] = useState(initialDishes);

  function changeTray(dish: DishId): void {
    setDishes((chosen) =>
      chosen.includes(dish) ? chosen.filter((id) => id !== dish) : [...chosen, dish],
    );
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <PageHeader />

      <main className="flex grow flex-col gap-5 px-5 pt-2 pb-8 md:gap-10 md:px-10 xl:flex-row xl:items-center xl:gap-20 xl:px-14">
        <div className="order-2 mx-auto w-full max-w-3xl xl:order-1 xl:max-w-none xl:grow xl:basis-0">
          <BreakfastTray dishes={dishes} />
        </div>

        <div className="contents xl:order-2 xl:flex xl:w-130 xl:flex-col xl:gap-8">
          <div className="order-1 flex flex-col gap-2">
            <h1 className="text-4xl font-semibold tracking-tight text-balance md:text-6xl">
              {translate(isOrdered ? 'breakfastOrderedTitle' : 'breakfastTitle')}
            </h1>

            <p className="text-lg text-pretty text-quiet md:text-xl">
              {translate(isOrdered ? 'breakfastOrderedDescription' : 'breakfastDescription')}
            </p>
          </div>

          <div className="order-3 flex flex-col gap-6">
            {isOrdered ? (
              <ul className="flex flex-col divide-y divide-line border-y border-line text-xl font-medium">
                {dishes.map((dish) => (
                  <li className="py-3" key={dish}>
                    {translate(DISH_NAMES[dish])}
                  </li>
                ))}
              </ul>
            ) : (
              <DishList dishes={dishes} onToggle={changeTray} />
            )}

            <ActionButton isQuiet={isOrdered}>
              {translate(isOrdered ? 'breakfastChange' : 'breakfastOrder')}
            </ActionButton>
          </div>
        </div>
      </main>
    </div>
  );
}
