# @soba/config

> The settings of a team for Soba: the schema of `soba.config.json`, its defaults and its check.

[Soba](../../apps/board/README.md#configuration) is the same for each team. This file holds what a team chooses. The
client, the Worker, the commands and the build of the Mac app read it with this one schema.

## Usage

```ts
import { parseConfig } from '@soba/config';

const config = parseConfig(text);
```

`parseConfig` fills each default. It throws with the name of the field when a value is wrong:

```
soba.config.json has a wrong setting.
✖ Use small letters, digits and hyphens.
  → at storybooks[0].prefix
```

It also refuses a name that it does not know. A program that can be older than the settings gives a second argument, `warn`.
Then `parseConfig` leaves these names out, and calls `warn` with a text that names them.

| Export | What it gives you |
| --- | --- |
| `parseConfig` | The settings in a text, checked and complete |
| `CONFIG`, `Config` | The schema and its type |
| `CLIENT_CONFIG`, `ClientConfig` | The part of the settings that the board shows, and nothing else |
| `SERVER_ADDRESS` | The check of the address of a server, for the settings and for the commands |
| `SOBA_COMMAND` | How a person runs a command of Soba |
| `CONFIG_FILE` | The name of the file |
| `LOCAL_PORT` | The port of the board on the computer of a person |
| `PAGE_LIMITS`, `MAX_PAGE_HEIGHT` | The smallest and the largest size of a page |

For the editor, `$schema` of the file names `config.schema.json` of this package. `codegen`
writes that file from the schema. It cannot hold one of the checks, so only `parseConfig` finds a name that stands
twice.

`project` and `symbol` are for the server, which lists the projects. The board of a computer has no server, so it takes
them from `CLIENT_CONFIG`.

The board puts some values into an address, a symbol or a page. So the schema refuses any other character in the
code of a language, the ID of a project, the prefix of a Storybook, the name of a size and the name of a symbol.

## Commands

| Command | What it does |
| --- | --- |
| `bun run --filter @soba/config codegen` | Writes the JSON Schema again |
| `bun run --filter @soba/config test` | Tests the check and the defaults |
