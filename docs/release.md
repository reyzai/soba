# Release Soba

A release has one version for everything: the Mac app, `@reyzai/soba` and `@reyzai/soba-bridge`. The version is
`version` in the root `package.json`. [release-please](https://github.com/googleapis/release-please) finds the next one
in the titles of the merged pull requests, and writes `CHANGELOG.md`.

| Title of a merged pull request | Before 1.0.0 | From 1.0.0 on |
| --- | --- | --- |
| `fix: …` | 0.1.0 to 0.1.1 | 1.0.0 to 1.0.1 |
| `feat: …` | 0.1.0 to 0.2.0 | 1.0.0 to 1.1.0 |
| `feat!: …` | 0.1.0 to 0.2.0 | 1.0.0 to 2.0.0 |

A project holds no version of Soba. Its server takes a new one by a nightly job, and the commands follow the server. So a release
is in the production of each such team within a day, and `latest` on npm is the switch.

## A normal release

1. Run `bun run release` on your computer. It opens the pull request of the release, or updates it. It needs
   [`gh`](https://cli.github.com) with your sign-in. With `--dry-run` it only prints the pull request.
2. Read the version and the changelog in the pull request. Merge it when CI and `release-build` are green.
3. Wait about 30 minutes for the workflow `release`. It makes the tag and a draft on GitHub, builds and signs the app for
   both architectures, sends it to Apple, and puts the files into the draft.
4. Open the draft from the waiting job `Publish to npm`. Load the disk image for your Mac, and start the app.
5. Press "Review deployments" in the run, select `release`, and approve. The workflow publishes both packages, then the
   release on GitHub. From then on, each installed app offers the update.
6. Give the version to [the Homebrew tap](https://github.com/reyzai/homebrew-soba). The second command writes the version and
   both checksums into the cask, and commits them:

   ```bash
   brew trust --cask reyzai/soba/soba
   brew bump-cask-pr --write-only --commit --version <version> reyzai/soba/soba
   git -C "$(brew --repository reyzai/soba)" push
   ```

Nothing is public before step 5, except the tag. Approve within 30 days. After that, GitHub ends the run and deletes its
files.

When a job fails, correct the cause and press "Re-run failed jobs". Do not press "Re-run all jobs": the tag is there
already, so the run would build nothing.

## What the workflow does

| Job | Environment | What it can reach |
| --- | --- | --- |
| Preflight | `signing` | Stops before the tag when a setting is missing |
| Tag and draft | None | Writes to the repository |
| npm packages, Compile | None | Nothing. The code of all dependencies runs here |
| Bundle | `signing` | The Developer ID and the key for the notarization |
| Update manifest | `signing` | The update key |
| Files of the draft | None | Writes to the repository |
| Publish to npm | `release` | npm, after the approval of a person |
| Publish the release | None | Writes to the repository. It runs only after npm |

Only a run on `main` can use the two environments, so no pull request reaches a secret. A pull request that changes the
release runs `release-build` as a dry run. It builds the same files with an ad hoc signature and an empty update
signature. It cannot check the Developer ID, the notarization, the update key and the two publishing jobs.

The app asks `releases/latest/download/latest.json` for an update. `apps/desktop/src-tauri/tauri.release.conf.json` holds
that address and the public key of the updates. A fork changes both there, the names of the packages in
`scripts/pack.ts`, and the address of the releases in `apps/board/src/update-card.tsx`.

## Prepare the first release

Do these steps once, in this order. `<owner>/<repo>` is this repository. Each secret goes from its file or your keyboard
into GitHub. Never put one into a chat, a file of the repo or an issue.

### 1. The settings on GitHub

`bun run settings` makes the environments, the rulesets and the rest of [the settings](github-settings.md). You then are
the person who approves a release. Do this first, because an environment without rules protects nothing.

### 2. The update key

An installed app takes only an update that this key signed. **When it is lost, no installed app can update itself again.**

1. Make the key. Choose a long password, and enter it twice:

   ```sh
   (cd apps/desktop && bunx tauri signer generate --write-keys ~/.soba/update.key)
   ```

2. Save the file `~/.soba/update.key` and its password in the password manager of the team, before you go on.
3. Give both to the workflow. The second command asks for the password:

   ```sh
   gh secret set TAURI_SIGNING_PRIVATE_KEY --env signing < ~/.soba/update.key
   gh secret set TAURI_SIGNING_PRIVATE_KEY_PASSWORD --env signing
   ```

4. Write the public key into the app, and merge the change. CI refuses the pull request of a release without it:

   ```sh
   config=apps/desktop/src-tauri/tauri.release.conf.json
   jq --rawfile key ~/.soba/update.key.pub '.plugins.updater.pubkey = $key' $config > new.json && mv new.json $config
   bun fmt $config
   ```

5. Delete the file of the key: `rm ~/.soba/update.key`.

### 3. The Developer ID

You need the certificate "Developer ID Application" of an [Apple Developer](https://developer.apple.com) team.

1. In Keychain Access, open "My Certificates" and select it. Choose File > Export Items, and save it as
   `~/Desktop/soba.p12` with a new password.
2. Give both to the workflow, and delete the file. The second command asks for the password:

   ```sh
   base64 -i ~/Desktop/soba.p12 | gh secret set APPLE_CERTIFICATE --env signing
   gh secret set APPLE_CERTIFICATE_PASSWORD --env signing
   rm ~/Desktop/soba.p12
   ```

### 4. The key for the notarization

1. In [App Store Connect](https://appstoreconnect.apple.com/access/integrations/api), make a team key with the access
   "Developer", or take one that you have. Apple gives its file only once.
2. Set the file, the ID of the key and the ID of the issuer. The two IDs are not secret:

   ```sh
   gh secret set APPLE_API_PRIVATE_KEY --env signing < ~/Downloads/AuthKey_<key ID>.p8
   gh variable set APPLE_API_KEY --env signing --body <key ID>
   gh variable set APPLE_API_ISSUER --env signing --body <issuer ID>
   ```

### 5. A trial with the real secrets

This builds, signs and notarizes the app from `main`, and publishes nothing. A wrong secret shows here, before it uses
up a version:

```sh
gh workflow run release-build.yml --ref main --field sign=true
```

When the run is green, load the artifact `release-files` from its page, and start the app from the disk image.

### 6. The public repository

Make the repository public, then run `bun run settings` again. It turns on the settings that GitHub has only for a public
repository. An app cannot load an update from a private one, so the workflow stops there.

### 7. The packages on npm

npm knows a trusted publisher only for a package that exists. So a person makes both packages once, with an empty version
`0.0.0`. The trust ends after 2 days without a release, so do this on the day of the release:

```sh
npm login
for name in soba soba-bridge; do
  folder=$(mktemp -d)
  echo "{ \"name\": \"@reyzai/$name\", \"version\": \"0.0.0\", \"license\": \"MIT\" }" > "$folder/package.json"
  npm publish --access public "$folder"
  npm trust github "@reyzai/$name" --repo <owner>/<repo> --file release.yml --env release --allow-publish
done
```

After the first release, open the settings of each package on npm, and select "Require two-factor authentication and
disallow tokens". Then only the workflow and a person with a second factor can publish.

Now make [a normal release](#a-normal-release).

## A bad release

An installed app never goes back to an older version. So stop the update first, then release a repaired version.

**Before the approval:** reject the deployment, and delete the draft with `gh release delete v0.2.0 --yes`. The version is
used up. Merge the repair, and make the next release.

**After the approval:**

1. Make the release before it the latest one. The apps then stop to offer the bad one:

   ```sh
   gh release edit v0.1.0 --latest
   ```

   When there is no earlier release, use `gh release edit v0.2.0 --prerelease`. The apps then find no update.

2. Point npm to the earlier version, and warn the people who have the bad one:

   ```sh
   for name in soba soba-bridge; do
     npm dist-tag add "@reyzai/$name@0.1.0" latest
     npm deprecate "@reyzai/$name@0.2.0" "It is broken. Use 0.2.1."
   done
   ```

3. Merge the repair, and make a normal release. It gets a higher version, and the apps that took the bad one update to it.

## The update key

**It is lost.** Installed apps refuse each update of another key, and nothing can change that.

1. Do [step 2](#2-the-update-key) again, with a new key.
2. Make a release. Its installed apps can update themselves again.
3. Write at the top of the README and of the release notes that everybody must load this version by hand, once.

**Somebody else has it.** That person can only harm an app that also gets a wrong `latest.json`, which GitHub serves. Change
the key without a break:

1. Make a new key, but do not set the two secrets yet. Write only the new public key into the app, and merge it.
2. In `release-build.yml`, the job "Update manifest" compares the signature with the key of the app, and would stop here. Give
   it the old public key for this one release.
3. Make a release. The old key signs it, so the installed apps take it, and with it the new public key.
4. Set the two secrets to the new key, and undo step 2. An app that skipped this release needs a download by hand.
