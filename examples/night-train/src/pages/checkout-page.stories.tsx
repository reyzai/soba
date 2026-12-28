import type { Meta, StoryObj } from '@storybook/react-vite';

import { CheckoutPage } from './checkout-page.tsx';

const meta = { component: CheckoutPage, title: 'Book/Checkout' } satisfies Meta<
  typeof CheckoutPage
>;

type Story = StoryObj<typeof meta>;

export const EmptyForm: Story = { args: { step: 'empty' } };

export const FilledIn: Story = { args: { step: 'filled' } };

export const CardRefused: Story = { args: { step: 'refused' } };

export const Paying: Story = { args: { step: 'paying' } };

export default meta;
