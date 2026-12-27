export function rowsOf(items: readonly string[]): string[] {
  return [...items];
}

export const labelFor = (code: string): string => code;

export const ownerOf = function (row: { readonly owner: string }): string {
  return row.owner;
};

export function readOwnerOf(row: { readonly owner: string }): string {
  return row.owner;
}

export async function waitFor(): Promise<void> {
  await Promise.resolve();
}

export function toFieldError(code: string): string {
  return code;
}

export async function waitForReleases(): Promise<void> {
  await Promise.resolve();
}

export const indexOf = ['a', 'b'].indexOf('b');

export function FieldFor(): null {
  return null;
}

export function of(value: number): number {
  return value;
}

export const Id = {
  of(raw: string): string {
    return raw;
  },
};

export class Overall {
  public static of(value: number): Overall {
    return new Overall(value);
  }

  public static from(value: number): Overall {
    return new Overall(value);
  }

  public constructor(public readonly value: number) {}

  public valueOf(): number {
    return this.value;
  }
}

export function statusAt(time: number): number {
  return time;
}

export const replicaWith = (name: string): string => name;

export function serveUnder(path: string): string {
  return path;
}

export function signIn(): null {
  return null;
}

export function isBefore(first: number, second: number): boolean {
  return first < second;
}

export function groupBy(items: readonly string[]): string[] {
  return [...items];
}

export function useKeyboardFocusWithin(): boolean {
  return false;
}
