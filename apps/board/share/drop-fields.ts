// A copy of the object without these fields.
export function dropFields<Item extends object>(
  item: Item,
  names: ReadonlySet<string>,
): Partial<Item> {
  const copy: Partial<Item> = { ...item };

  for (const name of names) {
    Reflect.deleteProperty(copy, name);
  }

  return copy;
}
