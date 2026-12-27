import type { Meta, StoryObj } from '@storybook/react-vite';

import { CART } from '#src/catalog.ts';

import { CartPage } from './cart-page.tsx';

const meta = { component: CartPage, title: 'Shop/Cart' } satisfies Meta<typeof CartPage>;

type Story = StoryObj<typeof meta>;

export const WithItems: Story = { args: { initialItems: CART } };

export const Empty: Story = { args: { initialItems: [] } };

export default meta;
