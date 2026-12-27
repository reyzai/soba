import type { MessageKey } from '#src/messages.ts';

export interface Product {
  // Gives the picture its color.
  readonly hue: number;
  readonly id: string;
  readonly nameKey: MessageKey;
  readonly price: number;
}

export const LAMP: Product = { hue: 75, id: 'lamp', price: 68, nameKey: 'productLamp' };
export const MUG: Product = { hue: 30, id: 'mug', price: 19, nameKey: 'productMug' };

export const PRODUCTS: readonly Product[] = [
  LAMP,
  MUG,
  { hue: 55, id: 'stool', price: 120, nameKey: 'productStool' },
  { hue: 190, id: 'vase', price: 42, nameKey: 'productVase' },
  { hue: 265, id: 'clock', price: 56, nameKey: 'productClock' },
  { hue: 145, id: 'blanket', price: 95, nameKey: 'productBlanket' },
];

export interface CartItem {
  readonly count: number;
  readonly product: Product;
}

export const CART: readonly CartItem[] = [
  { count: 1, product: LAMP },
  { count: 2, product: MUG },
];

export function addUp(items: readonly CartItem[]): number {
  return items.reduce((total, { count, product }) => total + count * product.price, 0);
}
