# @soba/test-config

> The parts that the tests of more than one package share.

| Export | What it gives you | Runner |
| --- | --- | --- |
| `./register-dom` | A page of [happy-dom](https://github.com/capricorn86/happy-dom) in the globals. Name it in `preload` of a `bunfig.toml`. | `bun test` |
| `createProcessConfig` | The Vitest config for tests that start real processes, one file at a time | Vitest |
| `REPORTERS` | The reporters of Vitest, and one that ends a run in which nothing happens for two minutes and names its tests. The two configs of this package have it | Vitest |
| `./worker-network` | `installWorkerNetwork`, which answers each `fetch` of a Worker from MSW | Vitest in workerd |
| `./browser` | `createBrowserConfig`, for tests that need a real layout. It starts Chromium without a window. | Vitest |

`bun run --filter @soba/test-config install:browser` installs that Chromium. Playwright has one for each of its versions.

A file `*.reduced-motion.test.tsx` runs in a Chromium that asks for reduced motion.

Bun runs most tests. Three kinds need another runtime, so they stay on Vitest: the Worker runs in workerd, the
layout needs Chromium, and the processes of Wrangler need Node.
