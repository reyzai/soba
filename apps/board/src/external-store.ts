import { useSyncExternalStore } from 'react';

// A state that lives outside the components, for all of them.
export class ExternalStore<State> {
  #state: State;
  readonly #subscribers = new Set<() => void>();

  public constructor(state: State) {
    this.#state = state;
  }

  public readonly subscribe = (onChange: () => void): (() => void) => {
    this.#subscribers.add(onChange);

    return (): void => {
      this.#subscribers.delete(onChange);
    };
  };

  public get state(): State {
    return this.#state;
  }

  public update(state: State): void {
    if (state === this.#state) {
      return;
    }

    this.#state = state;

    for (const onChange of this.#subscribers) {
      onChange();
    }
  }
}

// `select` gives a value of the state as it is. A new array or object on each call would render without
// an end.
export function useExternalStore<State, Value>(
  store: Pick<ExternalStore<State>, 'state' | 'subscribe'>,
  select: (state: State) => Value,
): Value {
  return useSyncExternalStore(store.subscribe, () => select(store.state));
}
