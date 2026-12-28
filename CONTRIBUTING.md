# Contribute to Soba

Thank you for your help. For a larger change, open an issue first, so nobody works for nothing.

1. Install [Bun](https://bun.com) 1.5 and [Node](https://nodejs.org) 26, on macOS 14 or later. The Mac app needs more, which
   [its README](apps/desktop/README.md#run-it) lists.
2. Fork the repository, and run `bun install`. It also turns on the git hooks.
3. Run `bun run start`, and open `http://localhost:6013`.
4. Make your change, with a test of its behaviour. [`AGENTS.md`](AGENTS.md) holds the commands, the folders and the rules,
   for people too.
5. Open a pull request. A maintainer starts the checks for you.

## The title of a pull request

The title becomes the commit and a line of the changelog, and it sets the next version. Write it as a
[Conventional Commit](https://www.conventionalcommits.org), such as `feat(board): show the comments of a page`:

| Type | When |
| --- | --- |
| `feat` | People can do something new |
| `fix` | Something works again |
| `docs`, `test`, `refactor`, `perf`, `ci`, `chore` | People who use Soba see no change |

Put a `!` before the colon when people must change something after the update.

## License

Your work gets the [MIT license](LICENSE) of this repository. Copy code of somebody else only when its license allows it, and
add its notice as [`AGENTS.md`](AGENTS.md#use-what-exists) says.

`bun install` also installs one tool that is not open source: `oxlint-plugin-react-doctor`, a part of the linter, has a
[modified MIT license](https://github.com/millionco/react-doctor/blob/main/LICENSE). It forbids the sale of the tool and its
use to train an AI model. No release of Soba holds it.
