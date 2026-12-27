import { m } from '#src/paraglide/messages.js';

export interface Product {
  // Gives the picture its color.
  readonly hue: number;
  readonly id: string;
  readonly price: number;
  readonly readName: () => string;
}

export const LAMP: Product = { hue: 75, id: 'lamp', price: 68, readName: m.productLamp };
export const MUG: Product = { hue: 30, id: 'mug', price: 19, readName: m.productMug };

export const PRODUCTS: readonly Product[] = [
  LAMP,
  MUG,
  { hue: 55, id: 'stool', price: 120, readName: m.productStool },
  { hue: 190, id: 'vase', price: 42, readName: m.productVase },
  { hue: 265, id: 'clock', price: 56, readName: m.productClock },
  { hue: 145, id: 'blanket', price: 95, readName: m.productBlanket },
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
