import type { Meta, StoryObj } from '@storybook/react-vite';

import { ORDERS } from '#src/orders.ts';

import { OrdersPage } from './orders-page.tsx';

const meta = { component: OrdersPage, title: 'Account/Orders' } satisfies Meta<typeof OrdersPage>;

type Story = StoryObj<typeof meta>;

export const WithOrders: Story = { args: { orders: ORDERS } };

export const NoOrders: Story = { args: { orders: [] } };

export default meta;
