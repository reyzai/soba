import { Ajv } from 'ajv';
import { z } from 'zod';

import { CLOUDFLARE_API } from './cloudflare-api/operations.gen.ts';

type Json = z.core.util.JSONType;

const ANSWERS = 'answers';
const REQUESTS = 'requests';
const JSON_TYPE = 'application/json';
const PARAMETER = z.object({ $ref: z.string().optional(), name: z.string().optional() });

const JSON_BY_KEY = z.record(z.string(), z.json());
const CONTENT = z.object({ content: JSON_BY_KEY.optional() });

const OPERATION = z.object({
  parameters: z.array(PARAMETER),
  requestBody: CONTENT,
  responses: z.record(z.string(), CONTENT),
  'x-api-token-group': z.array(z.string()),
});

const OPERATIONS = z.record(z.string(), OPERATION);

const NAMED = z.object({ name: z.string() });
const PARAMETERS = z.record(z.string(), NAMED);

const DOCUMENT = z.object({
  components: z.object({ parameters: PARAMETERS }),
  paths: z.record(z.string(), OPERATIONS),
});

type Operation = z.infer<typeof OPERATION>;

export interface KnownOperation {
  readonly address: string;
  readonly method: string;
  readonly operation: Operation;
}

// The schema has these rights under a longer name than the page for a new token.
const SCHEMA_NAMES = new Map([['Zone Read', 'Zone Zone Read']]);

// Wrangler sends it, and Cloudflare does not publish it.
const WRANGLER_QUERY = 'excludeScript';

const R2_RIGHTS = ['Workers R2 Storage Read', 'Workers R2 Storage Write'];

const FIELD = z.object({ default: z.json().optional(), readOnly: z.boolean().default(false) });

// One object describes a request and its answer. A request leaves out what only Cloudflare writes, and what has a
// default.
function toRequestSchema(value: Json): Json {
  if (Array.isArray(value)) {
    return value.map((item) => toRequestSchema(item));
  }

  const object = JSON_BY_KEY.safeParse(value);

  if (!object.success) {
    return value;
  }

  const result = Object.fromEntries(
    Object.entries(object.data).map(([key, item]) => [key, toRequestSchema(item)]),
  );

  const names = z.array(z.string()).safeParse(result['required']);
  const fields = JSON_BY_KEY.safeParse(result['properties']);

  if (!names.success || !fields.success) {
    return result;
  }

  const required = names.data.filter((name) => {
    const field = FIELD.safeParse(fields.data[name]);

    return !field.success || !(field.data.readOnly || field.data.default !== undefined);
  });

  return { ...result, required };
}

const answers = JSON_BY_KEY.parse(CLOUDFLARE_API);
const schema = DOCUMENT.parse(answers);
const requests = JSON_BY_KEY.parse(toRequestSchema(answers));

const ajv = new Ajv({ strict: false, validateFormats: false, validateSchema: false });

ajv.addSchema(answers, ANSWERS);
ajv.addSchema(requests, REQUESTS);

const patterns = Object.keys(schema.paths).map((address) => ({
  address,
  pattern: new RegExp(`^${address.replaceAll(/\{\w+\}/gu, '[^/]+')}$`, 'u'),
}));

function toPointer(...keys: readonly string[]): string {
  return keys.map((key) => key.replaceAll('~', '~0').replaceAll('/', '~1')).join('/');
}

// Answers what is wrong with a value.
function findFault(schemaId: string, pointer: string, value: Json): string | undefined {
  const validate = ajv.getSchema(`${schemaId}#/${pointer}`);

  if (validate === undefined) {
    return `The schema has no ${pointer}`;
  }

  return validate(value) === true ? undefined : ajv.errorsText(validate.errors);
}

export function findOperation(method: string, pathname: string): KnownOperation | undefined {
  const address = patterns.find(({ pattern }) => pattern.test(pathname))?.address ?? '';
  const name = method.toLowerCase();
  const operation = schema.paths[address]?.[name];

  return operation && { address, method: name, operation };
}

export function isAllowed(
  { address, operation }: KnownOperation,
  rights: ReadonlySet<string>,
): boolean {
  // The schema names no right for some operations of R2.
  const accepted = address.includes('/r2/') ? R2_RIGHTS : operation['x-api-token-group'];
  const names = new Set([...rights].map((right) => SCHEMA_NAMES.get(right) ?? right));

  // The upload of a file has a token of its own.
  return accepted.length === 0 || accepted.some((right) => names.has(right));
}

export function findQueryFault(
  { operation }: KnownOperation,
  query: readonly string[],
): string | undefined {
  const names = new Set(
    operation.parameters.map(
      ({ $ref, name }) => name ?? schema.components.parameters[$ref?.split('/').at(-1) ?? '']?.name,
    ),
  );

  const unknown = query.find((key) => key !== WRANGLER_QUERY && !names.has(key.split('.')[0]));

  return unknown === undefined ? undefined : `The schema has no query ${unknown}`;
}

export function findBodyFault(
  { address, method, operation }: KnownOperation,
  body: Json,
): string | undefined {
  return operation.requestBody.content?.[JSON_TYPE] === undefined
    ? undefined
    : findFault(
        REQUESTS,
        toPointer('paths', address, method, 'requestBody', 'content', JSON_TYPE, 'schema'),
        body,
      );
}

// Cloudflare answers `null` for a field without a value, also where its schema does not say so.
function dropNulls(value: Json): Json {
  if (Array.isArray(value)) {
    return value.map((item) => dropNulls(item));
  }

  const object = JSON_BY_KEY.safeParse(value);

  return object.success
    ? Object.fromEntries(
        Object.entries(object.data)
          .filter(([, item]) => item !== null)
          .map(([key, item]) => [key, dropNulls(item)]),
      )
    : value;
}

export function findAnswerFault(
  { address, method, operation }: KnownOperation,
  status: number,
  body: Json,
): string | undefined {
  const code = operation.responses[status] === undefined ? '4XX' : String(status);

  // Some refusals have no description of their content.
  if (operation.responses[code]?.content === undefined) {
    return undefined;
  }

  const pointer = toPointer(
    'paths',
    address,
    method,
    'responses',
    code,
    'content',
    JSON_TYPE,
    'schema',
  );

  const fault = findFault(ANSWERS, pointer, body);

  return fault === undefined ? undefined : findFault(ANSWERS, pointer, dropNulls(body));
}

// The upload of a Worker has its settings in one part of a form.
export function findMetadataFault(metadata: Json): string | undefined {
  return findFault(REQUESTS, 'components/schemas/workers_multipart-script-metadata', metadata);
}
