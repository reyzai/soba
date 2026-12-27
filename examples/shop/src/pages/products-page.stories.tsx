import type { Meta, StoryObj } from '@storybook/react-vite';

import { PRODUCTS } from '#src/catalog.ts';

import { ProductsPage } from './products-page.tsx';

const meta = { component: ProductsPage, title: 'Shop/Products' } satisfies Meta<
  typeof ProductsPage
>;

type Story = StoryObj<typeof meta>;

export const AllProducts: Story = { args: { products: PRODUCTS } };

export const NoProducts: Story = { args: { products: [] } };

export const Loading: Story = { args: { products: null } };

export default meta;
