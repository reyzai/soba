import type { Meta, StoryObj } from '@storybook/react-vite';

import { PAID_ORDER } from '#src/orders.ts';

import { OrderPage } from './order-page.tsx';

const meta = { component: OrderPage, title: 'Account/Order' } satisfies Meta<typeof OrderPage>;

type Story = StoryObj<typeof meta>;

export const Paid: Story = { args: { order: PAID_ORDER } };

export const OnItsWay: Story = { args: { order: { ...PAID_ORDER, status: 'onItsWay' } } };

export default meta;
