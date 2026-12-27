# @soba/oxlint-plugin-clean-code

> Lint rules for the names of functions.

## Usage

The plugin is registered in [`@soba/lint-config`](../lint-config):

```ts
{ name: 'clean-code', specifier: fileURLToPath(import.meta.resolve('@soba/oxlint-plugin-clean-code')) }
```

| Rule | What it refuses | Where it runs |
| --- | --- | --- |
| `no-trailing-preposition-in-function-names` | A function, a method, or a member that holds a function, whose name ends in a preposition | Every workspace |
| `require-verb-first-function-names` | The same targets, when the first word of the name is not a verb | Every workspace |

Both rules check the same targets: a function declaration, a `const` that holds a function, a
method, a `#private` method, a field that holds a function, and a method signature or a
function-typed property in an interface or a type literal. A member of an object literal typed by an
annotation or by `satisfies` follows its type, so the rules check the type's declaration instead. A member
whose name a platform, lodash or Cloudflare Turnstile fixes passes both (`FIXED_MEMBER_NAMES`), such as `valueOf`, `next`,
`waitUntil`, `sortBy` or `ready`. A free function with one of those names names its object instead.

### `no-trailing-preposition-in-function-names`

A name that ends in a preposition, such as `Of`, `At` or `With`, leaves out what the function takes.
Name the verb and its object: `toFieldError`, `waitForReleases`. A predicate passes, such as
`isBefore`, which names a relation as ECMAScript's `isPrototypeOf` does. The predicate prefixes
`is`, `has` and `can` live once in `src/shared/function-names.ts`, and both rules read them. A phrasal-verb particle,
such as the `In` of `signIn`, is not on the preposition list.

### `require-verb-first-function-names`

The first word of the name must be a verb: `findCandidate`, `parseLocale`. The rule holds two verb
lists: the approved verbs of PowerShell and the verbs this repo uses. A word joins `REPO_VERBS` only
when a reviewer approves it, and only for a name that uses it as a verb. A third-person form, such
as `matches` or `needs`, counts only when the declared return type is `boolean` or a type predicate,
so a plural noun such as `records` does not pass. A noun that is also a verb passes, such as
`request` or `count`.

These pass:

- A PascalCase name, such as a component.
- A first word that reads as the operation: `on`, `to`, `from`, `as`, `is`, `has`, `can`, `should`
  and `use`.
- A member of an object literal passed straight to a call, such as a library options object.
- A resolver typed by GraphQL Code Generator's `…Resolvers`, which keeps its SDL field name.
- A Paraglide message field: a member typed `MessageFunction`, or a function type that returns
  Paraglide's `LocalizedString`, with or without inputs. A plain `() => string` still needs a verb.
- A Vite or Rollup plugin factory whose declared return type is `Plugin` or `PluginOption`, such
  as `markdown()`. An inferred return type does not count.
- A name a library or an idiom fixes. `FIXED_FUNCTION_NAMES` lists each one with its source, such
  as Vitest's `setup` or Better Auth's `handler`.
- `of` and `from` as a method of a class, the static factory of ECMAScript's `Array.of`. A free
  function or an object member with that name is checked like any other.
- A `with…` name on a wrapper that returns a function or calls the callback it takes. Any other
  `with…` name starts with a verb.

## Caveats

`fixtures/` holds the valid and invalid names with their own oxlint config. The test runs oxlint
over that folder and reads the diagnostics, so a new rule needs a fixture to be covered.

## Commands

`bun run --filter @soba/oxlint-plugin-clean-code test` runs oxlint over the fixtures.
