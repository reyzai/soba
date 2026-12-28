import type { Meta, StoryObj } from '@storybook/react-vite';

import { FULL_TRAY } from '#src/breakfast.ts';

import { BreakfastPage } from './breakfast-page.tsx';

const meta = { component: BreakfastPage, title: 'On board/Breakfast' } satisfies Meta<
  typeof BreakfastPage
>;

type Story = StoryObj<typeof meta>;

export const Choosing: Story = { args: { initialDishes: ['coffee', 'egg'] } };

export const Ordered: Story = { args: { initialDishes: FULL_TRAY, isOrdered: true } };

export default meta;
