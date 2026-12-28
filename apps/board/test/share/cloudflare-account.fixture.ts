import type { Context } from 'hono';

import { Hono } from 'hono';
import { randomBytes, randomUUID } from 'node:crypto';
import { z } from 'zod';

import type { KnownOperation } from './cloudflare-schema.fixture.ts';

import {
  findAnswerFault,
  findBodyFault,
  findMetadataFault,
  findOperation,
  findQueryFault,
  isAllowed,
} from './cloudflare-schema.fixture.ts';

type Json = z.core.util.JSONType;
type Fields = Record<string, Json>;

const OK = 200;
const CREATED = 201;
const BAD_REQUEST = 400;
const FORBIDDEN = 403;
const NOT_FOUND = 404;
const CONFLICT = 409;
const TOO_MANY_REQUESTS = 429;

const ID_BYTES = 16;
const SECRET_BYTES = 32;
const DEFAULT_PAGE_SIZE = 20;

const API = '/client/v4';
const JWT = 'header.eyJleHAiOjk5OTk5OTk5OTl9.signature';
const NOW = '2027-01-04T08:00:00Z';
const NEXT_YEAR = '2028-01-04T08:00:00Z';

const ZONE_ID = randomBytes(ID_BYTES).toString('hex');

export const ACCOUNT_ID = randomBytes(ID_BYTES).toString('hex');
export const API_TOKEN = 'api-token-of-the-test';

// What the account knows of each domain beside its hostname and its Worker.
const DOMAIN_FIELDS = {
  cert_id: randomUUID(),
  enabled: true,
  environment: 'production',
  id: randomUUID(),
  previews_enabled: false,
  zone_id: ZONE_ID,
  zone_name: 'example.com',
};

const FIELDS = z.record(z.string(), z.json());

const RULES = z
  .object({
    decision: z.string(),
    id: z.string(),
    include: z.array(FIELDS),
    name: z.string(),
  })
  .catchall(z.json());

const POLICY_ITEMS = z.array(FIELDS);
const DESTINATIONS = z.array(z.looseObject({ uri: z.string() }));

const HASH = z.object({ hash: z.string() });
const UPLOAD_SESSION = z.object({ manifest: z.record(z.string(), HASH) });

const METADATA = z.looseObject({
  annotations: z.record(z.string(), z.string()).default({}),
  bindings: z.array(FIELDS),
});

// The settings that a team can change in the dashboard. A deployment without one of them takes it away.
const DASHBOARD_SETTINGS = z.object({
  cache_options: z.json().optional(),
  limits: z.json().optional(),
  logpush: z.json().optional(),
  observability: z.json().optional(),
  placement: z.json().optional(),
  tail_consumers: z.json().optional(),
});

const APPLICATION = z.looseObject({
  aud: z.string(),
  destinations: DESTINATIONS,
  id: z.string(),
  name: z.string(),
  policies: z.array(RULES),
});

type Policy = z.infer<typeof RULES>;
export type Application = z.infer<typeof APPLICATION>;

interface Bucket {
  // The project that the first publish fixed as the default one.
  defaultProject?: string;
  readonly files: string[];
  readonly name: string;
  isPublic: boolean;
}

interface DnsRecord {
  readonly name: string;
  readonly type: string;
}

type Domain = typeof DOMAIN_FIELDS & { readonly hostname: string; readonly service: string };

interface ServiceToken {
  readonly clientId: string;
  readonly createdAt: string;
  readonly id: string;
  readonly name: string;
  secret: string;
}

interface Script {
  readonly annotations: Readonly<Record<string, string>>;
  readonly bindings: readonly Fields[];
  // Whether it answers on `workers.dev`.
  hasOwnAddress: boolean;
  // Whether each of its versions has an address there too.
  hasPreviews: boolean;
  settings: Fields;
}

interface Route {
  readonly pattern: string;
  // A route without a Worker takes its addresses out of a wider route.
  readonly script?: string;
}

interface Problem {
  readonly code: number;
  readonly message: string;
  readonly status: number;
}

type WriteHook = (write: string, count: number) => Promise<void> | undefined;

interface AccountOptions {
  readonly name?: string;
  readonly token?: string;
  // The one domain of the account. An empty account has none.
  readonly zoneName?: string | undefined;
}

// Both answers are those of an account that never opened the page of the Workers.
const NO_SUBDOMAIN: Problem = {
  code: 10_007,
  message: 'workers.api.error.subdomain_not_found',
  status: NOT_FOUND,
};

const SUBDOMAIN_REQUIRED: Problem = {
  code: 10_063,
  message: 'You need a workers.dev subdomain in order to proceed.',
  status: FORBIDDEN,
};

const NO_WORKER: Problem = {
  code: 10_007,
  message: 'This Worker does not exist on your account.',
  status: NOT_FOUND,
};

function createId(): string {
  return randomBytes(ID_BYTES).toString('hex');
}

function createAnswer(result: Json, status = OK): Response {
  return Response.json({ errors: [], messages: [], result, success: true }, { status });
}

function createPage({ req }: Context, items: readonly Json[]): Response {
  const page = Number(req.query('page') ?? 1);
  const size = Number(req.query('per_page') ?? DEFAULT_PAGE_SIZE);
  const result = items.slice((page - 1) * size, page * size);

  return Response.json({
    errors: [],
    messages: [],
    result,
    result_info: { count: result.length, page, per_page: size, total_count: items.length },
    success: true,
  });
}

function createFailure({ code, message, status }: Problem): Response {
  return Response.json(
    { errors: [{ code, message }], messages: [], result: null, success: false },
    { status },
  );
}

type TokenAnswer = Readonly<
  Record<'client_id' | 'created_at' | 'duration' | 'expires_at' | 'id' | 'name', string>
>;

function describeToken({ clientId, createdAt, id, name }: ServiceToken): TokenAnswer {
  return {
    client_id: clientId,
    created_at: createdAt,
    duration: '8760h',
    expires_at: NEXT_YEAR,
    id,
    name,
  };
}

async function readBody(message: Request | Response): Promise<Json> {
  const body: unknown = await message.clone().json();

  return z.json().parse(body);
}

async function readFields({ req }: Context): Promise<Fields> {
  const body: unknown = await req.json();

  return FIELDS.parse(body);
}

/*
 * Stands in for the API of Cloudflare, and keeps what a command made. It checks each request and each of its own
 * answers against the schema that Cloudflare publishes, and the rights of the token too.
 */
export class CloudflareAccount {
  public applications: Application[] = [];
  public readonly buckets = new Map<string, Bucket>();
  public readonly dnsRecords: DnsRecord[] = [];
  public readonly domains: Domain[] = [];
  // What does not fit to the schema. A test expects none.
  public readonly faults: string[] = [];
  // The rule groups, which a policy names by their ID.
  public readonly groups: Fields[] = [];
  public hasR2 = true;
  public hasZeroTrust = true;
  // Whether a token with these rights gets the name of its account from the list of accounts.
  public isListed = true;
  // The applications of somebody else, as Cloudflare answers them.
  public readonly foreignApplications: Fields[] = [];
  public readonly loginMethods: string[] = ['cloudflare'];
  // The hosts that a stranger could open after a write. A test expects none.
  public readonly openHosts: string[] = [];
  public policies: Policy[] = [];
  public rights = new Set<string>([
    'Access: Apps and Policies Write',
    'Access: Organizations, Identity Providers, and Groups Write',
    'Access: Service Tokens Write',
    'DNS Read',
    'Workers R2 Storage Write',
    'Workers Routes Read',
    'Workers Scripts Write',
    'Zone Read',
  ]);
  public readonly routes: Route[] = [];
  public readonly scripts = new Map<string, Script>();
  public serviceTokens: ServiceToken[] = [];
  public readonly teamDomain = 'acme.cloudflareaccess.com';
  public readonly token: string;
  // An account that never opened the page of the Workers has none.
  public workersSubdomain: string | undefined = 'acme';
  // Each request that changed something, in order.
  public readonly writes: string[] = [];
  public zoneStatus = 'active';

  readonly #api = new Hono().basePath(API);
  readonly #name: string;
  readonly #zoneName: string | undefined;
  #isLost = false;
  #hookRun: Promise<void> | undefined;
  #onWrite: WriteHook | undefined;
  #refusals = 0;

  public constructor({ name = 'Acme', token = API_TOKEN, ...zone }: AccountOptions = {}) {
    this.#name = name;
    this.#zoneName = 'zoneName' in zone ? zone.zoneName : 'example.com';
    this.token = token;
    this.#serveAccounts();
    this.#serveZones();
    this.#serveLogins();
    this.#servePolicies();
    this.#serveApplications();
    this.#serveServiceTokens();
    this.#serveBuckets();
    this.#serveDomains();
    this.#serveUploads();
    this.#serveScriptState();
    this.#serveScripts();
    this.#serveScriptAddresses();
  }

  public async answer(request: Request): Promise<Response> {
    const pathname = new URL(request.url).pathname.replace(API, '');
    const refusal = await this.#findRefusal(request, pathname);
    const answer = refusal ? createFailure(refusal) : await this.#api.fetch(request.clone());

    await this.#hookRun;

    const operation = findOperation(request.method, pathname);

    const fault = operation && findAnswerFault(operation, answer.status, await readBody(answer));

    if (fault !== undefined) {
      this.faults.push(`The answer to ${request.method} ${pathname}: ${fault}`);
    }

    return answer;
  }

  // Runs after each change, and before its answer.
  public onWrite(hook: WriteHook): void {
    this.#onWrite = hook;
  }

  // The next requests get the answer of a busy API.
  public refuseRequests(count: number): void {
    this.#refusals = count;
  }

  // Cloudflare makes the DNS record itself.
  public attachHost(hostname: string, service: string): void {
    this.domains.push({ ...DOMAIN_FIELDS, hostname, service });
    this.dnsRecords.push({ name: hostname, type: 'AAAA' });
  }

  // Whether the connection breaks before the answer of this change.
  public takeLostAnswer(): boolean {
    const isLost = this.#isLost;

    this.#isLost = false;

    return isLost;
  }

  public dropAnswer(): void {
    this.#isLost = true;
  }

  public findApplication(host: string): Application | undefined {
    return this.applications.find(({ destinations }) =>
      destinations.some(({ uri }) => uri === host),
    );
  }

  async #findRefusal(request: Request, pathname: string): Promise<Problem | undefined> {
    const authorization = request.headers.get('authorization');

    if (this.#refusals > 0) {
      this.#refusals -= 1;

      return {
        code: 10_429,
        message: 'Please wait and consider throttling your request speed',
        status: TOO_MANY_REQUESTS,
      };
    }

    // The files of a Worker go up with the token that their session gave.
    if (authorization !== `Bearer ${this.token}` && authorization !== `Bearer ${JWT}`) {
      return { code: 9109, message: 'Invalid access token', status: FORBIDDEN };
    }

    const operation = findOperation(request.method, pathname);

    if (operation === undefined) {
      // Wrangler asks here whether it knows the Worker. The schema has no such request.
      if (!pathname.includes('/workers/services/')) {
        this.faults.push(`The schema has no ${request.method} ${pathname}`);
      }

      return undefined;
    }

    if (!isAllowed(operation, this.rights)) {
      return { code: 10_000, message: 'Authentication error', status: FORBIDDEN };
    }

    return (await this.#findBadRequest(request, operation)) ?? this.#findClosedProduct(pathname);
  }

  async #findBadRequest(request: Request, operation: KnownOperation): Promise<Problem | undefined> {
    const type = request.headers.get('content-type') ?? '';
    const query = [...new URL(request.url).searchParams.keys()];

    const fault =
      findQueryFault(operation, query) ??
      (type.includes('json') ? findBodyFault(operation, await readBody(request)) : undefined);

    if (fault === undefined) {
      return undefined;
    }

    this.faults.push(`${operation.method} ${operation.address}: ${fault}`);

    return { code: 10_001, message: fault, status: BAD_REQUEST };
  }

  // A new account has neither product before a person turns it on.
  #findClosedProduct(pathname: string): Problem | undefined {
    if (pathname.includes('/access/') && !this.hasZeroTrust) {
      return { code: 9999, message: 'access.api.error.not_enabled', status: FORBIDDEN };
    }

    const [, bucket] = /\/r2\/buckets\/(?<name>[^/]+)/u.exec(pathname) ?? [];

    if (pathname.includes('/r2/') && !this.hasR2) {
      return {
        code: 10_042,
        message: 'Please enable R2 through the Cloudflare Dashboard.',
        status: FORBIDDEN,
      };
    }

    return bucket === undefined || this.buckets.has(bucket)
      ? undefined
      : { code: 10_006, message: 'The specified bucket does not exist.', status: NOT_FOUND };
  }

  // The hosts come from the state after it.
  #addWrite({ req }: Context): void {
    const write = `${req.method} ${req.path.replace(`${API}/accounts/${ACCOUNT_ID}/`, '')}`;

    this.writes.push(write);

    for (const { hostname } of this.domains) {
      const policies = this.findApplication(hostname)?.policies ?? [];

      if (
        policies.length === 0 ||
        policies.some(({ include }) => include.some((rule) => 'everyone' in rule))
      ) {
        this.openHosts.push(`${hostname} after ${write}`);
      }
    }

    this.#hookRun = this.#onWrite?.(write, this.writes.length);
  }

  #serveAccounts(): void {
    this.#api.get('/accounts', (context) =>
      createPage(
        context,
        this.isListed ? [{ id: ACCOUNT_ID, name: this.#name, type: 'standard' }] : [],
      ),
    );
  }

  #serveZones(): void {
    const zone = {
      account: { id: ACCOUNT_ID, name: this.#name },
      activated_on: NOW,
      created_on: NOW,
      development_mode: 0,
      id: ZONE_ID,
      meta: {},
      modified_on: NOW,
      name: this.#zoneName ?? '',
      name_servers: ['ada.ns.cloudflare.com', 'bob.ns.cloudflare.com'],
      original_dnshost: null,
      original_name_servers: null,
      original_registrar: null,
      owner: { id: ACCOUNT_ID, name: this.#name, type: 'organization' },
      plan: {},
    };

    this.#api.get('/zones', (context) => {
      const name = context.req.query('name') ?? this.#zoneName;
      const isKnown = this.#zoneName !== undefined && name === this.#zoneName;

      return createPage(context, isKnown ? [{ ...zone, status: this.zoneStatus }] : []);
    });

    this.#api.get('/zones/:zone/dns_records', (context) => {
      const name = context.req.query('name.exact');

      const records = this.dnsRecords
        .filter((record) => record.name === name)
        .map((record) => ({
          comment: '',
          content: '192.0.2.1',
          created_on: NOW,
          data: {},
          id: createId(),
          meta: {},
          modified_on: NOW,
          name: record.name,
          proxiable: true,
          proxied: true,
          settings: {},
          tags: [],
          ttl: 1,
          type: record.type,
        }));

      return createPage(context, records);
    });

    this.#api.get('/zones/:zone/workers/routes', () =>
      createAnswer(this.routes.map((route) => ({ ...route, id: createId() }))),
    );
  }

  #serveLogins(): void {
    this.#api.get('/accounts/:account/access/groups', (context) =>
      createPage(context, this.groups),
    );

    this.#api.get('/accounts/:account/access/organizations', () =>
      createAnswer({ auth_domain: this.teamDomain, name: 'Acme' }),
    );

    this.#api.get('/accounts/:account/access/identity_providers', (context) =>
      createPage(
        context,
        this.loginMethods.map((type) => ({ config: {}, id: randomUUID(), name: type, type })),
      ),
    );

    this.#api.post('/accounts/:account/access/identity_providers', async (context) => {
      const body = await readFields(context);

      this.loginMethods.push(z.string().parse(body['type']));
      this.#addWrite(context);

      return createAnswer({ ...body, id: randomUUID() }, CREATED);
    });
  }

  #servePolicies(): void {
    const address = '/accounts/:account/access/policies';

    this.#api.get(address, (context) =>
      createPage(
        context,
        this.policies.map((policy) => ({ ...policy, reusable: true })),
      ),
    );

    this.#api.post(address, async (context) => {
      const policy = RULES.parse({ ...(await readFields(context)), id: randomUUID() });

      this.policies.push(policy);
      this.#addWrite(context);

      return createAnswer({ ...policy, reusable: true }, CREATED);
    });

    this.#api.put(`${address}/:id`, async (context) => {
      const id = context.req.param('id');
      const policy = RULES.parse({ ...(await readFields(context)), id });

      this.policies = this.policies.map((other) => (other.id === id ? policy : other));

      this.applications = this.applications.map((application) => ({
        ...application,
        policies: application.policies.map((other) => (other.id === id ? policy : other)),
      }));

      this.#addWrite(context);

      return createAnswer({ ...policy, reusable: true });
    });
  }

  // An application takes a policy of the account by its ID, and one of its own in full. It shows both in full.
  #readApplication(body: Fields, fixed: Fields): Application {
    const items = POLICY_ITEMS.parse(body['policies']);

    return APPLICATION.parse({
      ...body,
      ...fixed,
      policies: items.map(
        (item) => this.policies.find(({ id }) => id === item['id']) ?? RULES.parse(item),
      ),
      self_hosted_domains: DESTINATIONS.parse(body['destinations']).map(({ uri }) => uri),
    });
  }

  #serveApplications(): void {
    const address = '/accounts/:account/access/apps';

    this.#api.get(address, (context) =>
      createPage(context, [
        ...this.foreignApplications,
        ...this.applications.map((application) => ({
          ...FIELDS.parse(application),
          policies: application.policies.map((policy, index) => ({
            ...policy,
            precedence: index + 1,
          })),
        })),
      ]),
    );

    this.#api.post(address, async (context) => {
      const application = this.#readApplication(await readFields(context), {
        aud: randomBytes(SECRET_BYTES).toString('hex'),
        created_at: NOW,
        id: randomUUID(),
        updated_at: NOW,
      });

      this.applications.push(application);
      this.#addWrite(context);

      return createAnswer(FIELDS.parse(application), CREATED);
    });

    this.#api.put(`${address}/:id`, async (context) => {
      const id = context.req.param('id');
      const { aud = '' } = this.applications.find((other) => other.id === id) ?? {};

      const application = this.#readApplication(await readFields(context), {
        aud,
        created_at: NOW,
        id,
        updated_at: NOW,
      });

      this.applications = this.applications.map((other) => (other.id === id ? application : other));

      this.#addWrite(context);

      return createAnswer(FIELDS.parse(application));
    });
  }

  #serveServiceTokens(): void {
    const address = '/accounts/:account/access/service_tokens';

    this.#api.get(address, (context) =>
      createPage(
        context,
        this.serviceTokens.map((token) => describeToken(token)),
      ),
    );

    this.#api.post(address, async (context) => {
      const { name } = z.object({ name: z.string() }).parse(await readFields(context));

      const token = {
        clientId: `${createId()}.access`,
        createdAt: new Date().toISOString(),
        id: randomUUID(),
        name,
        secret: randomBytes(SECRET_BYTES).toString('hex'),
      };

      this.serviceTokens.push(token);
      this.#addWrite(context);

      return createAnswer({ ...describeToken(token), client_secret: token.secret }, CREATED);
    });

    this.#api.post(`${address}/:id/rotate`, (context) => {
      const token = this.serviceTokens.find(({ id }) => id === context.req.param('id'));

      if (token === undefined) {
        return createFailure({ code: 12_130, message: 'not_found', status: NOT_FOUND });
      }

      token.secret = randomBytes(SECRET_BYTES).toString('hex');
      this.#addWrite(context);

      return createAnswer({ ...describeToken(token), client_secret: token.secret });
    });
  }

  #serveBuckets(): void {
    const address = '/accounts/:account/r2/buckets';

    this.#api.get(`${address}/:name`, (context) =>
      createAnswer({ creation_date: NOW, name: context.req.param('name') }),
    );

    this.#api.post(address, async (context) => {
      const { name } = z.object({ name: z.string() }).parse(await readFields(context));

      if (this.buckets.has(name)) {
        return createFailure({
          code: 10_004,
          message: 'The bucket you tried to create already exists, and you own it.',
          status: CONFLICT,
        });
      }

      this.buckets.set(name, { files: [], isPublic: false, name });
      this.#addWrite(context);

      return createAnswer({ creation_date: NOW, name });
    });

    this.#api.get(`${address}/:name/objects`, (context) => {
      const { defaultProject, files = [] } = this.buckets.get(context.req.param('name')) ?? {};
      const prefix = context.req.query('prefix') ?? '';

      const objects = files.map((key) => ({ custom_metadata: {}, key }));

      const defaultProjects =
        defaultProject === undefined
          ? []
          : [{ custom_metadata: { id: defaultProject }, key: 'default-project' }];

      return createAnswer(
        [...objects, ...defaultProjects].filter(({ key }) => key.startsWith(prefix)),
      );
    });

    this.#api.get(`${address}/:name/domains/managed`, (context) =>
      createAnswer({
        bucketId: createId(),
        domain: 'pub-1.r2.dev',
        enabled: this.buckets.get(context.req.param('name'))?.isPublic ?? false,
      }),
    );

    this.#api.get(`${address}/:name/domains/custom`, () => createAnswer({ domains: [] }));
  }

  #serveDomains(): void {
    const address = '/accounts/:account/workers/domains';

    this.#api.get(address, (context) => {
      const hostname = context.req.query('hostname');

      return createAnswer(
        this.domains.filter((domain) => hostname === undefined || domain.hostname === hostname),
      );
    });

    this.#api.put(address, async (context) => {
      const domain = z
        .object({ hostname: z.string(), service: z.string() })
        .parse(await readFields(context));

      const { hostname, service } = domain;
      const owner = this.domains.find((other) => other.hostname === hostname);

      if (owner !== undefined && owner.service !== service) {
        return createFailure({
          code: 100_116,
          message: `Hostname '${hostname}' already in use by another Worker`,
          status: CONFLICT,
        });
      }

      if (owner === undefined && this.dnsRecords.some(({ name }) => name === hostname)) {
        return createFailure({
          code: 100_117,
          message: `Hostname '${hostname}' already has externally managed DNS records`,
          status: CONFLICT,
        });
      }

      if (owner === undefined) {
        this.attachHost(hostname, service);
      }

      this.#addWrite(context);

      return createAnswer({ ...DOMAIN_FIELDS, ...domain });
    });
  }

  // What Wrangler sends before the Worker: the files of the client.
  #serveUploads(): void {
    this.#api.post(
      '/accounts/:account/workers/scripts/:name/assets-upload-session',
      async (context) => {
        const { manifest } = UPLOAD_SESSION.parse(await readFields(context));

        this.#addWrite(context);

        return createAnswer({
          buckets: [Object.values(manifest).map(({ hash }) => hash)],
          jwt: JWT,
        });
      },
    );

    this.#api.post('/accounts/:account/workers/assets/upload', (context) => {
      this.#addWrite(context);

      return createAnswer({ jwt: JWT }, CREATED);
    });
  }

  // What Wrangler reads about the Worker that it replaces.
  #serveScriptState(): void {
    const address = '/accounts/:account/workers/scripts/:name';

    this.#api.get(`${address}/deployments`, (context) =>
      this.scripts.has(context.req.param('name'))
        ? createAnswer({ deployments: [] })
        : createFailure(NO_WORKER),
    );

    this.#api.get(`${address}/secrets`, () => createAnswer([]));

    this.#api.get(`${address}/settings`, (context) => {
      const script = this.scripts.get(context.req.param('name'));

      return script === undefined
        ? createFailure(NO_WORKER)
        : createAnswer({
            ...script.settings,
            annotations: script.annotations,
            bindings: [...script.bindings],
          });
    });
  }

  #serveScripts(): void {
    const address = '/accounts/:account/workers/scripts/:name';

    this.#api.get('/accounts/:account/workers/services/:name', (context) =>
      this.scripts.has(context.req.param('name'))
        ? createAnswer({
            default_environment: {
              environment: 'production',
              script: { last_deployed_from: 'wrangler', tag: createId() },
            },
            id: context.req.param('name'),
          })
        : createFailure(NO_WORKER),
    );

    this.#api.get('/accounts/:account/workers/workers/:name', (context) => {
      const name = context.req.param('name');
      const script = this.scripts.get(name);

      if (script === undefined) {
        return createFailure(NO_WORKER);
      }

      const { hasOwnAddress, hasPreviews } = script;

      return createAnswer({
        created_on: NOW,
        id: createId(),
        logpush: false,
        name,
        observability: {},
        references: {
          dispatch_namespace_outbounds: [],
          domains: [],
          durable_objects: [],
          queues: [],
          workers: [],
        },
        subdomain: { enabled: hasOwnAddress, previews_enabled: hasPreviews },
        tags: [],
        tail_consumers: [],
        updated_on: NOW,
      });
    });

    this.#api.put(address, async (context) => {
      const form = await context.req.formData();
      const text = z.string().parse(form.get('metadata'));
      const metadata = FIELDS.parse(JSON.parse(text));
      const fault = findMetadataFault(metadata);

      if (fault !== undefined) {
        this.faults.push(`The settings of the Worker: ${fault}`);
      }

      if (this.workersSubdomain === undefined) {
        return createFailure(SUBDOMAIN_REQUIRED);
      }

      const { annotations, bindings } = METADATA.parse(metadata);

      // Each new Worker gets both addresses, and an upload leaves them as they are.
      const { hasOwnAddress = true, hasPreviews = true } =
        this.scripts.get(context.req.param('name')) ?? {};

      this.scripts.set(context.req.param('name'), {
        annotations,
        bindings,
        hasOwnAddress,
        hasPreviews,
        settings: FIELDS.parse(DASHBOARD_SETTINGS.parse(metadata)),
      });

      this.#addWrite(context);

      return createAnswer({
        entry_point: 'server.js',
        etag: createId(),
        id: context.req.param('name'),
        startup_time_ms: 5,
      });
    });
  }

  #serveScriptAddresses(): void {
    const address = '/accounts/:account/workers/scripts/:name/subdomain';

    this.#api.get('/accounts/:account/workers/subdomain', () =>
      this.workersSubdomain === undefined
        ? createFailure(NO_SUBDOMAIN)
        : createAnswer({ subdomain: this.workersSubdomain }),
    );

    this.#api.put('/accounts/:account/workers/subdomain', async (context) => {
      const { subdomain } = z.object({ subdomain: z.string() }).parse(await readFields(context));

      this.workersSubdomain = subdomain;
      this.#addWrite(context);

      return createAnswer({ subdomain });
    });

    this.#api.get(address, (context) => {
      const { hasOwnAddress = false, hasPreviews = false } =
        this.scripts.get(context.req.param('name')) ?? {};

      return createAnswer({ enabled: hasOwnAddress, previews_enabled: hasPreviews });
    });

    this.#api.post(address, async (context) => {
      const { enabled, previews_enabled: hasPreviews } = z
        .object({ enabled: z.boolean(), previews_enabled: z.boolean() })
        .parse(await readFields(context));

      const script = this.scripts.get(context.req.param('name'));

      if (script !== undefined) {
        script.hasOwnAddress = enabled;
        script.hasPreviews = hasPreviews;
      }

      this.#addWrite(context);

      return createAnswer({ enabled, previews_enabled: hasPreviews });
    });
  }
}
