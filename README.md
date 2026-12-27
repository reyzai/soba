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

1. Load `@soba/bridge` as an addon in the `.storybook/main.ts` of your product.
2. Name your Storybook in [`soba.config.json`](soba.config.json). This is all that it needs:

```json
{
  "storybooks": [{ "prefix": "web", "app": "." }]
}
```

`app` is the folder that has your `.storybook`.

[The board](apps/board#configuration) has every other setting.

## For a team

The server is one Cloudflare Worker in your own account, with Cloudflare Access in front of it.
[`apps/board`](apps/board#a-server-for-a-team) holds what it needs.

## Work on Soba

[`AGENTS.md`](AGENTS.md) holds the commands, the folders and the rules, for people too.

## License

[MIT](LICENSE). [The notices of the copied components](packages/ui/THIRD-PARTY-NOTICES.md) and
[of the lint rules](packages/oxlint-plugin-anti-slop/LICENSE) stay with their code.
