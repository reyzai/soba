# @soba/lint-config

> The lint config of the whole repo: its rules, overrides, import boundaries and settings.

`bun lint` reads it through `oxlint.config.ts` in the root, which holds nothing else. The code of our own rules is
in the `oxlint-plugin-*` packages.

## Usage

The root config is one line:

```ts
export { config as default } from '@soba/lint-config';
```

This package declares every plugin as a dependency. `src/base.ts` hands oxlint the absolute path
of each one, from `import.meta.resolve`. Of the lint tools, the root declares only this package.

| File | What it holds |
| --- | --- |
| `src/index.ts` | `config`, the parts below joined in order |
| `src/base.ts` | The categories, the environments, the ignore patterns, the plugins and the options |
| `src/rules.ts` | The rules that apply to every file, with the react-doctor rules from one `src/react-doctor/` file per category |
| `src/boundaries.ts` | The `boundaries/dependencies` rule: which package may import which |
| `src/padding-lines.ts` | The `@stylistic/padding-line-between-statements` rule: the blank lines between statements |
| `src/overrides/` | The overrides, in ordered runs |
| `src/settings.ts` | The plugin settings, with each path read from the repo root |

## Caveats

> [!IMPORTANT]
> A later override wins over an earlier one, so the order of the overrides is behaviour. Each file
> under `src/overrides/` holds one run of the array, and `src/index.ts` joins the runs in order.
> Move an override to another run only when no other override sets its rule for the same file.

`boundaries/root-path` and the Tailwind entry point need absolute paths. `src/settings.ts` reads
the repo root three levels above its own folder. Node loads the file from its real path, not
through the `node_modules` link, so the depth holds for every consumer.

Each `import.meta.resolve` call takes a literal name, because knip counts a dependency only from a
literal argument. `import/resolver` names the TypeScript resolver by its folder for the same reason.
The boundaries plugin loads that folder with `require`, which reads `main`, the CommonJS build.
