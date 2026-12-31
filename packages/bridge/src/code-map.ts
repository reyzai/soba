import { z } from 'zod';

// What the code of a built Storybook consists of, for the question which states a change can touch.
export const CODE_MAP_FILE = 'code-map.json';

// Each function of the tracked code adds its number to this set when it runs.
export const RUNS_VARIABLE = 'sobaRuns';

// A name in another module: the path of the module, and what it exports there. `*` is everything.
const REFERENCE = z.tuple([z.string(), z.string()]);
const REFERENCES = z.record(z.string(), REFERENCE);

const TRACKED_FUNCTION = z.object({
  hash: z.string(),
  id: z.number(),
  // The modules that it loads later.
  loads: z.array(z.string()),
  uses: z.array(z.string()),
});

// A statement at the top of a module. Its own hash leaves its functions out.
const CODE_PART = z.object({
  functions: z.array(TRACKED_FUNCTION),
  hash: z.string(),
  // It names nothing, so it is there for its effect.
  isEffect: z.boolean(),
  label: z.string(),
  names: z.array(z.string()),
  uses: z.array(z.string()),
});

export type CodePart = z.infer<typeof CODE_PART>;

const CODE_MODULE = z.object({
  exports: REFERENCES,
  imports: REFERENCES,
  parts: z.array(CODE_PART),
  // The modules of which it exports everything.
  stars: z.array(z.string()),
});

export type CodeModule = z.infer<typeof CODE_MODULE>;

const STYLE_RULE = z.object({
  // The rule shows only on a page with all of these.
  classes: z.array(z.string()),
  // The variable or the animation that it defines.
  defines: z.string().nullable(),
  hash: z.string(),
  uses: z.array(z.string()),
});

export type StyleRule = z.infer<typeof STYLE_RULE>;

export const CODE_MAP = z.object({
  // The code that no module of the project imports, such as Storybook itself.
  base: z.string(),
  // The hash of each other file that a module imports, such as an image or a package.
  files: z.record(z.string(), z.string()),
  // By the path from the folder of the build, as the index of Storybook writes it.
  modules: z.record(z.string(), CODE_MODULE),
  rules: z.array(STYLE_RULE),
});

export type CodeMap = z.infer<typeof CODE_MAP>;
