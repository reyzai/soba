import type { CartItem } from '#src/catalog.ts';

import { CART, MUG } from '#src/catalog.ts';

export const STATUS_NAMES = {
  delivered: 'orderDelivered',
  onItsWay: 'orderOnItsWay',
  paid: 'orderPaid',
} as const;

export interface Order {
  readonly arrivesOn: string;
  readonly items: readonly CartItem[];
  readonly number: string;
  readonly status: keyof typeof STATUS_NAMES;
}

export const PAID_ORDER: Order = {
  arrivesOn: '2026-03-12',
  items: CART,
  number: '1042',
  status: 'paid',
};

export const ORDERS: readonly Order[] = [
  PAID_ORDER,
  {
    arrivesOn: '2026-02-20',
    items: [{ count: 4, product: MUG }],
    number: '1017',
    status: 'delivered',
  },
];
