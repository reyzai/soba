// Writes the operations of the Cloudflare API that `soba setup` and `soba deploy` use into
// `operations.gen.ts`, word for word, but without the descriptions and the examples. The stand-in of the tests
// checks each request and each of its own answers against them.
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';

const COMMIT = '194ec6f335455631b89ae8d33a1ceb991831076b';
const SOURCE = `https://raw.githubusercontent.com/cloudflare/api-schemas/${COMMIT}/openapi.json`;
const OUTPUT = path.join(import.meta.dirname, 'operations.gen.ts');

const INDENT = 2;

const ACCOUNT = '/accounts/{account_id}';
const APPS = `${ACCOUNT}/access/apps`;
const BUCKETS = `${ACCOUNT}/r2/buckets`;
const POLICIES = `${ACCOUNT}/access/policies`;
const SCRIPT = `${ACCOUNT}/workers/scripts/{script_name}`;
const SERVICE_TOKENS = `${ACCOUNT}/access/service_tokens`;

const OPERATIONS = {
  '/accounts': ['get'],
  '/zones': ['get'],
  '/zones/{zone_id}/dns_records': ['get'],
  '/zones/{zone_id}/workers/routes': ['get'],
  [APPS]: ['get', 'post'],
  [`${APPS}/{app_id}`]: ['put'],
  [BUCKETS]: ['post'],
  [`${BUCKETS}/{bucket_name}`]: ['get'],
  [`${BUCKETS}/{bucket_name}/domains/custom`]: ['get'],
  [`${BUCKETS}/{bucket_name}/domains/managed`]: ['get'],
  [`${BUCKETS}/{bucket_name}/objects`]: ['get'],
  [POLICIES]: ['get', 'post'],
  [`${POLICIES}/{policy_id}`]: ['put'],
  [SCRIPT]: ['put'],
  [`${SCRIPT}/assets-upload-session`]: ['post'],
  [`${SCRIPT}/deployments`]: ['get'],
  [`${SCRIPT}/secrets`]: ['get'],
  [`${SCRIPT}/settings`]: ['get'],
  [`${SCRIPT}/subdomain`]: ['get', 'post'],
  [SERVICE_TOKENS]: ['get', 'post'],
  [`${SERVICE_TOKENS}/{service_token_id}/rotate`]: ['post'],
  [`${ACCOUNT}/access/groups`]: ['get'],
  [`${ACCOUNT}/access/identity_providers`]: ['get', 'post'],
  [`${ACCOUNT}/access/organizations`]: ['get'],
  [`${ACCOUNT}/workers/assets/upload`]: ['post'],
  [`${ACCOUNT}/workers/domains`]: ['get', 'put'],
  [`${ACCOUNT}/workers/subdomain`]: ['get', 'put'],
  [`${ACCOUNT}/workers/workers/{worker_id}`]: ['get'],
} satisfies Readonly<Record<string, readonly string[]>>;

type Json = z.core.util.JSONType;
type JsonObject = Record<string, Json>;

const OBJECT = z.record(z.string(), z.json());
const COMPONENTS = z.record(z.string(), OBJECT);

// The parameters of all methods of a path stand beside the methods.
const PATH = z.record(z.string(), z.json());

const DOCUMENT = z.object({
  components: COMPONENTS,
  openapi: z.string(),
  paths: z.record(z.string(), PATH),
});

const REFERENCE = /^#\/components\/(?<kind>[^/]+)\/(?<name>.+)$/u;

// A field can also have one of these names, and then an object stands behind it.
const WORDS = new Set(['description', 'summary', 'title']);
const EXAMPLES = new Set(['example', 'examples', 'externalDocs']);

function isWord([key, value]: readonly [string, Json]): boolean {
  return (
    (WORDS.has(key) && z.string().safeParse(value).success) ||
    EXAMPLES.has(key) ||
    (key.startsWith('x-') && key !== 'x-api-token-group')
  );
}

function removeWords(value: Json): Json {
  if (Array.isArray(value)) {
    return value.map((item) => removeWords(item));
  }

  const object = OBJECT.safeParse(value);

  return object.success
    ? Object.fromEntries(
        Object.entries(object.data)
          .filter((entry) => !isWord(entry))
          .map(([key, item]) => [key, removeWords(item)]),
      )
    : value;
}

function listReferences(value: Json): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((item) => listReferences(item));
  }

  const object = OBJECT.safeParse(value);

  return object.success
    ? Object.entries(object.data).flatMap(([key, item]) => {
        const reference = key === '$ref' ? z.string().safeParse(item) : undefined;

        return reference?.success === true ? [reference.data] : listReferences(item);
      })
    : [];
}

// Adds each component that a value names, and each one that those name in turn.
function addComponents(
  value: Json,
  source: z.infer<typeof COMPONENTS>,
  components: Record<string, JsonObject>,
): void {
  for (const reference of listReferences(value)) {
    const { kind = '', name = '' } = REFERENCE.exec(reference)?.groups ?? {};
    const component = source[kind]?.[name];

    if (component === undefined) {
      throw new Error(`The schema has no ${reference}.`);
    }

    if (components[kind]?.[name] === undefined) {
      components[kind] = { ...components[kind], [name]: removeWords(component) };
      addComponents(component, source, components);
    }
  }
}

const response = await fetch(SOURCE);
const { components: source, openapi, paths } = DOCUMENT.parse(await response.json());
const components: Record<string, JsonObject> = {};

const operations = Object.fromEntries(
  Object.entries(OPERATIONS).map(([address, methods]) => [
    address,
    Object.fromEntries(
      methods.map((method) => {
        const operation = OBJECT.parse(paths[address]?.[method]);
        const { parameters = [], requestBody = {}, responses = {} } = operation;
        const rights = operation['x-api-token-group'] ?? [];

        const parts = removeWords({
          parameters,
          requestBody,
          responses,
          'x-api-token-group': rights,
        });

        addComponents(parts, source, components);

        return [method, parts];
      }),
    ),
  ]),
);

const document = JSON.stringify({ openapi, paths: operations, components }, undefined, INDENT);

await writeFile(
  OUTPUT,
  `// \`bun run codegen:cloudflare-api\` writes this file.\nexport const CLOUDFLARE_API: unknown = ${document};\n`,
);
