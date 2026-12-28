# @soba/notices

> The licences of the code of others that Soba ships, for the notices of a release.

A release holds the work of other people, and their licences ask for a notice. The build writes it as
`THIRD-PARTY-NOTICES.txt`, from what really is in the release. No list is kept by hand.

Each build of the client of the board writes such a file too, with the parts of the client alone. The settings of a board
link to it.

| Part | Where the build finds it |
| --- | --- |
| npm packages | The files in each bundle: the client, the Worker, the commands and the window of the Mac app |
| Copied components, and the icons in a style sheet | `packages/ui/third-party-notices.json` |
| Helper code of Bun and esbuild | `bundler-notices.json`. A bundler lists no helper of its own |
| The Rust standard library | The page with its licences that `rustc` ships |
| Rust crates | `cargo-about`, from `Cargo.lock` |
| `cloudflared` and its Go modules | `go version -m`, from the released program |

The build stops at:

- a part with a licence that is not in `src/accepted-licenses.ts`. Read the licence, then add its SPDX name or drop the
  part.
- a part that names no licence.
- an input of a bundle that is neither in a package nor a file of this repo.
- a part that ships no text of its licence. Copy the file from the repository of the part, at the same version, to
  `license-texts/<name>@<version>/LICENSE`. A `/` in the name becomes `+`.

No program can see that a person copied a component, or that a style sheet holds an icon. Add its notice to `packages/ui/third-party-notices.json`.
