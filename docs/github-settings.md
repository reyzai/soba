# The settings on GitHub

`bun run settings` applies them to the repository of your folder. You need the role of an admin, and `gh` with your sign-in.
`bun run settings --dry-run` prints each change and makes none. Run it again after somebody changed a setting by hand.

| Setting | Why |
| --- | --- |
| Squash is the only merge, with the title of the pull request | release-please finds the next version in these titles |
| The ruleset `main` asks for a pull request and a green `CI` on the newest `main` | Each commit of `main` passed the checks |
| The ruleset `versions` refuses to move or delete a tag `v*` | A version always means the same code |
| Only the actions that the workflows use may run, each at a full commit hash | A stolen action cannot get in |
| The token of a workflow can only read, and cannot approve a pull request | A job asks for each right that it needs |
| The environment `signing` accepts only `main` | It holds the secrets of the signature |
| The environment `release` accepts only `main`, and waits for you | Nothing becomes public without a person |
| A published release cannot change | Nobody can put another file into it |
| Dependabot alerts | They name a dependency with a known fault. Renovate makes the updates |

GitHub has these for a public repository alone, or sells them for a private one. So run the command again when the
repository is public:

| Setting | Why |
| --- | --- |
| Secret scanning, also before a push | It stops a secret on its way into the repo |
| Private reports of vulnerabilities | [`SECURITY.md`](../SECURITY.md) sends people there |
| Each pull request of an outside person waits for an approval before its workflows run | Nobody uses the runners for other work |

Two things need a hand:

- Give [Renovate](https://github.com/apps/renovate) access to this repository. It reads `renovate.json`.
- When a second person may merge, add that person to the reviewers of `release` and of `signing`. Then no single account can
  sign or publish alone.
