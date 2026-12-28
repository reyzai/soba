import type { JSX } from 'react';

import { useState } from 'react';

import type { DishId } from '#src/breakfast.ts';

import { DISH_NAMES } from '#src/breakfast.ts';
import { ActionButton } from '#src/components/action-button.tsx';
import { BreakfastTray } from '#src/components/breakfast-tray.tsx';
import { DishList } from '#src/components/dish-list.tsx';
import { PageHeader } from '#src/components/page-header.tsx';
import { TrainWindow } from '#src/components/train-window.tsx';
import { Landscape } from '#src/landscapes/landscape.tsx';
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
    <div className="flex min-h-dvh flex-col gap-5 max-xl:pb-8 md:gap-10 xl:flex-row xl:gap-0">
      <div className="contents xl:flex xl:grow xl:basis-0 xl:flex-col">
        <PageHeader />

        <main className="contents xl:flex xl:grow xl:flex-col xl:gap-10 xl:pt-6">
          <div className="flex flex-col gap-2 px-5 max-xl:-mt-3 md:px-10 md:max-xl:-mt-8 xl:px-14">
            <h1 className="text-4xl font-semibold tracking-tight text-balance md:text-6xl">
              {translate(isOrdered ? 'breakfastOrderedTitle' : 'breakfastTitle')}
            </h1>

            <p className="text-lg text-pretty text-quiet md:text-xl">
              {translate(isOrdered ? 'breakfastOrderedDescription' : 'breakfastDescription')}
            </p>
          </div>

          <div className="flex flex-col gap-6 px-5 max-xl:order-2 md:px-10 xl:grow xl:justify-between xl:rounded-t-4xl xl:bg-panel xl:px-14 xl:pt-10 xl:pb-14">
            {isOrdered ? (
              <ul className="flex flex-col divide-y divide-line border-y border-line text-xl font-medium xl:text-2xl">
                {dishes.map((dish) => (
                  <li className="py-3 xl:py-5" key={dish}>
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
        </main>
      </div>

      <div className="max-xl:order-1 max-xl:mx-auto max-xl:w-full max-xl:max-w-3xl max-xl:px-5 md:max-xl:px-10 xl:flex xl:w-7/12 xl:flex-col xl:gap-10 xl:bg-frame xl:p-14">
        <TrainWindow className="min-h-60 grow max-xl:hidden">
          <Landscape name="lagoon" />
        </TrainWindow>

        <BreakfastTray dishes={dishes} />
      </div>
    </div>
  );
}
