# @soba/oxlint-plugin-anti-slop

> Lint rules against the type-level shapes a model reaches for.

Fifteen rules refuse chained assertions, `unknown` parameters and returns, runtime `typeof`
branching, module mocking, `Reflect` escapes and the other shapes that hide a missing type.

## Usage

The plugin is already registered in [`@soba/lint-config`](../lint-config), so
every workspace runs it:

```ts
{ name: 'anti-slop', specifier: fileURLToPath(import.meta.resolve('@soba/oxlint-plugin-anti-slop')) }
```

Run the upstream tests from the repo root:

```sh
bun run --filter @soba/oxlint-plugin-anti-slop test
```

## Caveats

> [!NOTE]
> `src/` is a pristine copy of [dmmulroy/anti-slop](https://github.com/dmmulroy/anti-slop) under
> MIT: tag `v0.1.2`, commit `e8c4880471b23ab7f216fba7b27d173a6ef07d4c`, tagged 2026-08-31, fetched
> 2026-10-04, without `src/effect/`. Do not edit it. A fix goes upstream first, then arrives
> through a re-sync.

To re-sync to a new upstream tag:

1. Replace `src/` with the upstream `src/`, without `src/effect/`.
2. Run `bun fmt` at the repo root, then the tests of this package.
3. Update the tag, the commit and the dates above.
4. When upstream no longer exports `isPopulatedObjectExpression` and `WideningTargetKind`, delete
   this package's `ignoreIssues` entry in [`knip.json`](../../knip.json).
