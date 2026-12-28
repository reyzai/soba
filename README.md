# Soba

One board with every state of every page of your product. Live, together, on your Mac.

Soba reads the Storybooks that you already have. Each story becomes a page on a canvas that you can zoom, press and
type in. Your team sees the same board: faces, cursors, comments, and texts that people change without the code.

> [!NOTE]
> Soba has no release yet. For now you run it from this repo.

## Try it

You need [Bun](https://bun.com) 1.5, [Node](https://nodejs.org) 26 and macOS 14 or later.

```bash
bun install
bun run start
```

That builds the small shop in [`examples/shop`](examples/shop) and shows it at `http://localhost:6013`. The Mac app has
the icons and the window: [`apps/desktop`](apps/desktop#run-it) says how to start it.

## Show your own product

Soba needs a Storybook 10 and Git. Your framework, your bundler, your package manager and the way you build are your
choice.

1. Load `@reyzai/soba-bridge` as an addon in the `.storybook/main.ts` of your product.
2. Name your Storybook in [`soba.config.json`](soba.config.json). This is all that it needs:

```json
{
  "storybooks": [{ "prefix": "web", "app": "." }]
}
```

`app` is the folder that has your `.storybook`.

[The board](apps/board#configuration) has every other setting.

## Let an agent work with it

An agent can find a state, take a picture of it, and read, answer and resolve the comments of your team. It gets six
tools from an [MCP](https://modelcontextprotocol.io) server, and [a skill](skills/soba/SKILL.md) that says how to use
them. In Claude Code, install both from your clone, after `bun install`:

```bash
claude plugin marketplace add <the folder of your clone>
claude plugin install soba@soba
```

- Start the agent in the folder of your product. The tools read `soba.config.json` there, and the board on your computer.
- An install from GitHub brings the skill alone. The tools need the packages that `bun install` puts into your clone.
- Comments need [a server](#for-a-team), and the sign-in of the person. The agent then writes under their name, with a mark.
- A picture needs Google Chrome.
- A comment is a text of somebody else. The skill tells the agent to ask you first, before it acts on a comment that is
  not yours. No tool can enforce that.

A project that has the package needs no clone. [Its guide](apps/board/PACKAGE.md#let-an-agent-work-with-it) says how to
add both.

[The commands](apps/board/share#tools-for-an-agent) hold what each tool does, and how to add the server to another agent.

## For a team

The server is one Cloudflare Worker in your own account, with Cloudflare Access in front of it. `soba setup` makes it in
one run. [The guide](apps/board/PACKAGE.md#a-server-for-a-team) says what it needs, what it costs and how to remove it.
One server holds [several projects](apps/board#several-projects-on-one-server), each with its own boards, languages and
sizes.

## Work on Soba

[`AGENTS.md`](AGENTS.md) holds the commands, the folders and the rules, for people too.

## License

[MIT](LICENSE). [The notices of the copied components](packages/ui/third-party-notices.json) and
[of the lint rules](packages/oxlint-plugin-anti-slop/LICENSE) stay with their code.
