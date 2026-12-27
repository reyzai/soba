export interface Metrics {
  countAnswersOf(handler: string): string;
  readonly emailFor: (localPart: string) => string;
  readonly ownerOf: string;
  readonly waitUntil: (promise: Promise<void>) => void;
  toFieldError(code: string): string;
}

export abstract class Limits {
  readonly #keyOf = (address: string): string => address;

  public static from(address: string): string {
    return address;
  }

  public get rowsOf(): string {
    return this.#keyOf('');
  }

  public valueOf(): number {
    return 0;
  }

  public sendKeys(address: string): string {
    return this.#hashOf(address);
  }

  #hashOf(address: string): string {
    return address;
  }

  protected abstract rowsFor(owner: string): string[];
}

export const answers = {
  labelOf(code: string): string {
    return code;
  },
  otpFor: async (address: string): Promise<string> => address,
  indexOf: (): number => -1,
  owner: 'a',
};

interface Lookup {
  readonly indexFor: (code: string) => number;
}

export const typedLookup: Lookup = { indexFor: (code) => code.length };

export const untypedLookup = { indexFor: (code: string): number => code.length };

export class Registry {
  public entryFor(key: string): string {
    return key;
  }
}

export class CachedRegistry extends Registry {
  public override entryFor(key: string): string {
    return key;
  }
}

export type Lookups = {
  readonly ownerOf: (id: string) => string;
  rowsFor(id: string): string;
};

export const satisfiedLookup = { indexFor: (code: string) => code.length } satisfies Lookup;
