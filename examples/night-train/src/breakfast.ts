import type { MessageKey } from '#src/messages.ts';

export type DishId = 'berries' | 'cheese' | 'coffee' | 'croissant' | 'egg' | 'juice';

export const DISH_NAMES: Readonly<Record<DishId, MessageKey>> = {
  berries: 'dishBerries',
  cheese: 'dishCheese',
  coffee: 'dishCoffee',
  croissant: 'dishCroissant',
  egg: 'dishEgg',
  juice: 'dishJuice',
};

export const DISHES: readonly DishId[] = [
  'coffee',
  'juice',
  'croissant',
  'egg',
  'berries',
  'cheese',
];

export const FULL_TRAY: readonly DishId[] = ['coffee', 'juice', 'croissant', 'berries'];
