import { RuleTester } from 'oxlint/plugins-dev';
import { describe, it } from 'vitest';

// Vitest's `describe` returns its suite collector, where `RuleTester` expects a void function.
RuleTester.describe = (name, suite): void => {
  describe(name, suite);
};

RuleTester.it = it;
