import type { Meta, StoryObj } from '@storybook/react-vite';

import { addUp, CART } from '#src/catalog.ts';
import { formatPrice } from '#src/format.ts';
import { translate } from '#src/messages.ts';

import { CheckoutPage } from './checkout-page.tsx';

const meta = { component: CheckoutPage, title: 'Shop/Checkout' } satisfies Meta<
  typeof CheckoutPage
>;

type Story = StoryObj<typeof meta>;

export const EmptyForm: Story = {};

export const MissingFields: Story = {
  play: async ({ canvas, userEvent }) => {
    const name = translate('checkoutPay', { total: formatPrice(addUp(CART)) });

    await userEvent.click(canvas.getByRole('button', { name }));
  },
};

export const CardRefused: Story = { args: { isCardRefused: true } };

export default meta;
