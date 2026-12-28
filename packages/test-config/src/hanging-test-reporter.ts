import type { ReportedHookContext, Reporter, TestCase, TestModule, Vitest } from 'vitest/node';

import { configDefaults } from 'vitest/config';

// Longer than the longest time limit of a test and of a hook, so each of them ends by its own limit first.
const LIMIT_MS = 120_000;

type Entity = ReportedHookContext['entity'];

function describeEntity(entity: Entity): string {
  return entity.type === 'module'
    ? entity.relativeModuleId
    : `${entity.module.relativeModuleId} > ${entity.fullName}`;
}

/*
 * Ends a run in which nothing happens any more, and names the tests that still run. Vitest gives a test and a hook
 * a time limit, but none to the clean-up of a fixture, and none to a program that outlives its test and holds the
 * output of the run.
 */
class HangingTestReporter implements Reporter {
  readonly #running = new Set<string>();
  #hasEnded = false;
  #isWatching = false;
  #timer: NodeJS.Timeout | undefined;

  public onInit({ config }: Vitest): void {
    this.#isWatching = config.watch;
  }

  public onTestRunStart(): void {
    this.#restart();
  }

  public onTestModuleQueued(testModule: TestModule): void {
    this.#start(describeEntity(testModule));
  }

  public onTestModuleEnd(testModule: TestModule): void {
    this.#end(describeEntity(testModule));
  }

  public onTestCaseReady(testCase: TestCase): void {
    this.#start(describeEntity(testCase));
  }

  public onTestCaseResult(testCase: TestCase): void {
    this.#end(describeEntity(testCase));
  }

  public onHookStart({ entity, name }: ReportedHookContext): void {
    this.#start(`${describeEntity(entity)} (${name})`);
  }

  public onHookEnd({ entity, name }: ReportedHookContext): void {
    this.#end(`${describeEntity(entity)} (${name})`);
  }

  public onTestRunEnd(): void {
    this.#hasEnded = true;
    this.#restart();
  }

  #start(name: string): void {
    this.#running.add(name);
    this.#restart();
  }

  #end(name: string): void {
    this.#running.delete(name);
    this.#restart();
  }

  #restart(): void {
    clearTimeout(this.#timer);

    // A person who watches the tests ends the run.
    if (this.#isWatching) {
      return;
    }

    // The timer alone keeps no run alive.
    this.#timer = setTimeout(() => {
      this.#stop();
    }, LIMIT_MS).unref();
  }

  // An error in a timer ends the process, and Vitest then ends its workers.
  #stop(): never {
    const reason = this.#hasEnded
      ? 'The tests ended, but a program that one of them started still runs.'
      : ['These tests hang:', ...this.#running].join('\n  ');

    throw new Error(`Nothing happened for ${String(LIMIT_MS)} ms. ${reason}`);
  }
}

// The reporters that Vitest has by itself, and the one for a test that hangs.
export const REPORTERS = [...configDefaults.reporters, new HangingTestReporter()];
