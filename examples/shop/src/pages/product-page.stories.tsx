import type { Meta, StoryObj } from '@storybook/react-vite';

import { LAMP } from '#src/catalog.ts';

import { ProductPage } from './product-page.tsx';

const meta = {
  args: { product: LAMP },
  component: ProductPage,
  title: 'Shop/Product',
} satisfies Meta<typeof ProductPage>;

type Story = StoryObj<typeof meta>;

export const InStock: Story = {};

export const SoldOut: Story = { args: { isSoldOut: true } };

export default meta;
