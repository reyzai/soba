export interface Copy {
  rateLimitCopy(): string;
  readonly minutes: (count: number) => string;
  readonly owner: string;
  readonly waitUntil: (promise: Promise<void>) => void;
  sendCode(address: string): string;
}

export class ImageSource {
  readonly answered = (): boolean => true;

  public limitedBody(): string {
    return this.#nextAttempt();
  }

  public valueOf(): number {
    return 0;
  }

  public async shutdown(): Promise<void> {
    await Promise.resolve();
  }

  public readText(): string {
    return '';
  }

  #nextAttempt(): string {
    return '';
  }
}

export const alerts = {
  emailAlert(): string {
    return '';
  },
  indexOf: (): number => -1,
  charAt: (): string => '',
  readAlert: (): string => '',
};

export const logger = {
  child: (): string => '',
  error(): void {},
  fatal(): void {},
  info(): void {},
};

export const hook = {
  handler: async (): Promise<void> => {},
  matcher(): boolean {
    return true;
  },
};

function register(options: unknown): unknown {
  return options;
}

export const registered = register({
  email(): string {
    return '';
  },
});

type QueryResolvers = Record<'viewer', () => string>;
type UserResolvers = Record<'photo', () => string>;

export const viewer: NonNullable<QueryResolvers['viewer']> = () => '';

export const User: UserResolvers = {
  photo: () => '',
};

export const userCard = {
  photo: () => '',
};

export const iterator = {
  next: async (): Promise<IteratorResult<string>> => ({ done: true, value: undefined }),
};

export interface FieldProps {
  readonly children: (value: string) => string;
}

export const preview = {
  beforeEach: (): void => {},
};

export const visitor = {
  after(): void {},
};

export const Overall = {
  of: (value: number): number => value,
};

export function cn(...names: readonly string[]): string {
  return names.join(' ');
}

type LocalizedString = string & { readonly __brand: 'LocalizedString' };
type MessageFunction = (inputs?: Record<string, never>) => LocalizedString;

export interface NavLink {
  readonly label: MessageFunction;
  readonly heading: (inputs: { count: number }) => LocalizedString;
  readonly title: (locale: string) => string;
  readonly counter: () => number;
  readonly status: () => Promise<string>;
  caption(): string;
}

interface Transition {
  readonly types: () => string[];
}

export const typedTransition: Transition = { types: () => ['morph'] };

export const untypedTransition = { types: (): string[] => ['morph'] };

export const schema = Object.freeze({ resolvers: { Query: { hello: (): string => 'hi' } } });

export const resolvers = { Query: { hello: (): string => 'hi' } };

export class Container {
  public containerStarted(): string {
    return 'base';
  }
}

export class StartedContainer extends Container {
  public override containerStarted(): string {
    return 'started';
  }
}

export const turnstile = { ready: (callback: () => void): void => callback() };

export const satisfiedTransition = { types: () => ['morph'] } satisfies Transition;

export type Handlers = {
  readonly ownerRow: (id: string) => string;
  viewerRow(id: string): string;
};

export class Slot {
  public static of(): Slot {
    return new Slot();
  }

  public static from(): Slot {
    return new Slot();
  }
}

export const caption = (): string => '';
