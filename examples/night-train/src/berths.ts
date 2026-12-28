export interface Berth {
  readonly isTaken: boolean;
  readonly number: string;
}

export interface Cabin {
  readonly berths: readonly [Berth, Berth];
  readonly number: string;
}

const CABIN_COUNT = 10;
const TAKEN = new Set(['11', '12', '21', '41', '51', '52', '62', '71', '91', '92', '102']);

function createBerth(cabin: string, place: string): Berth {
  const number = cabin + place;

  return { isTaken: TAKEN.has(number), number };
}

export const CABINS: readonly Cabin[] = Array.from({ length: CABIN_COUNT }, (_item, index) => {
  const number = String(index + 1);

  return { berths: [createBerth(number, '1'), createBerth(number, '2')], number };
});
