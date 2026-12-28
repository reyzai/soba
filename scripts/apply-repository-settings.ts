// Applies the settings of this repository on GitHub. `docs/github-settings.md` says what each one is for. A second run
// brings back a setting that somebody changed. With `--dry-run` it prints each change and makes none.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { argv, stdout } from 'node:process';
import { text } from 'node:stream/consumers';
import { z } from 'zod';

const INDENT = 2;
// The app of GitHub Actions. No other app can report the check then.
const GITHUB_ACTIONS = 15_368;
const IS_DRY_RUN = argv.includes('--dry-run');

type JsonValue = boolean | number | string | RequestBody | readonly JsonValue[];

interface RequestBody {
  readonly [field: string]: JsonValue;
}

const REPOSITORY = z.object({ private: z.boolean() });
const PERSON = z.object({ id: z.number() });
const RULESET = z.object({ id: z.number(), name: z.string() });
const BRANCH_POLICY = z.object({ name: z.string() });
const BRANCH_POLICIES = z.object({ branch_policies: z.array(BRANCH_POLICY) });

// `gh` puts the repository of this folder into `{owner}/{repo}`.
async function callGitHub(method: string, path: string, body?: RequestBody): Promise<string> {
  const input = body === undefined ? [] : ['--input', '-'];

  const child = spawn('gh', ['api', '--method', method, path, ...input], {
    stdio: ['pipe', 'pipe', 'inherit'],
  });

  child.stdin.end(body === undefined ? '' : JSON.stringify(body));

  const [answer] = await Promise.all([text(child.stdout), once(child, 'close')]);

  if (child.exitCode !== 0) {
    throw new Error(`GitHub refused ${method} ${path}.`);
  }

  return answer;
}

async function read<Schema extends z.ZodType>(
  path: string,
  schema: Schema,
): Promise<z.infer<Schema>> {
  return schema.parse(JSON.parse(await callGitHub('GET', path)));
}

async function change(method: string, path: string, body?: RequestBody): Promise<void> {
  stdout.write(`${method} ${path}\n`);

  if (body !== undefined) {
    stdout.write(`${JSON.stringify(body, null, INDENT)}\n`);
  }

  if (!IS_DRY_RUN) {
    await callGitHub(method, path, body);
  }
}

async function applyMergeSettings(): Promise<void> {
  await change('PATCH', 'repos/{owner}/{repo}', {
    allow_merge_commit: false,
    allow_rebase_merge: false,
    allow_squash_merge: true,
    delete_branch_on_merge: true,
    has_wiki: false,
    squash_merge_commit_message: 'COMMIT_MESSAGES',
    // The next version comes from the type of each change in these titles.
    squash_merge_commit_title: 'PR_TITLE',
  });
}

async function applyRulesets(): Promise<void> {
  const rulesets = [
    {
      conditions: { ref_name: { exclude: [], include: ['~DEFAULT_BRANCH'] } },
      enforcement: 'active',
      name: 'main',
      rules: [
        { type: 'deletion' },
        { type: 'non_fast_forward' },
        { type: 'required_linear_history' },
        {
          parameters: {
            allowed_merge_methods: ['squash'],
            dismiss_stale_reviews_on_push: false,
            require_code_owner_review: false,
            require_last_push_approval: false,
            required_approving_review_count: 0,
            required_review_thread_resolution: true,
          },
          type: 'pull_request',
        },
        {
          parameters: {
            required_status_checks: [{ context: 'CI', integration_id: GITHUB_ACTIONS }],
            strict_required_status_checks_policy: true,
          },
          type: 'required_status_checks',
        },
      ],
      target: 'branch',
    },
    {
      conditions: { ref_name: { exclude: [], include: ['refs/tags/v*'] } },
      enforcement: 'active',
      name: 'versions',
      rules: [{ type: 'deletion' }, { type: 'update' }],
      target: 'tag',
    },
  ];

  const existing = await read('repos/{owner}/{repo}/rulesets', z.array(RULESET));

  await Promise.all(
    rulesets.map(async (ruleset) => {
      const id = existing.find(({ name }) => name === ruleset.name)?.id;

      await (id === undefined
        ? change('POST', 'repos/{owner}/{repo}/rulesets', ruleset)
        : change('PUT', `repos/{owner}/{repo}/rulesets/${id}`, ruleset));
    }),
  );
}

async function applyActionsSettings(): Promise<void> {
  await change('PUT', 'repos/{owner}/{repo}/actions/permissions', {
    allowed_actions: 'selected',
    enabled: true,
    sha_pinning_required: true,
  });

  await change('PUT', 'repos/{owner}/{repo}/actions/permissions/selected-actions', {
    github_owned_allowed: true,
    patterns_allowed: [
      'Swatinem/rust-cache@*',
      'googleapis/release-please-action@*',
      'jdx/mise-action@*',
      'oven-sh/setup-bun@*',
      're-actors/alls-green@*',
    ],
    verified_allowed: false,
  });

  await change('PUT', 'repos/{owner}/{repo}/actions/permissions/workflow', {
    can_approve_pull_request_reviews: false,
    default_workflow_permissions: 'read',
  });
}

// Only `main` reaches an environment, so no pull request gets a secret.
async function applyEnvironment(name: string, reviewers: readonly RequestBody[]): Promise<void> {
  const environment = `repos/{owner}/{repo}/environments/${name}`;

  await change('PUT', environment, {
    deployment_branch_policy: { custom_branch_policies: true, protected_branches: false },
    prevent_self_review: false,
    reviewers,
  });

  const policies = `${environment}/deployment-branch-policies`;

  const { branch_policies: branches } = IS_DRY_RUN
    ? { branch_policies: [] }
    : await read(policies, BRANCH_POLICIES);

  if (!branches.some((branch) => branch.name === 'main')) {
    await change('POST', policies, { name: 'main', type: 'branch' });
  }
}

// GitHub has these for a public repository alone, or sells them for a private one.
async function applyPublicSettings(): Promise<void> {
  await change('PATCH', 'repos/{owner}/{repo}', {
    security_and_analysis: {
      secret_scanning: { status: 'enabled' },
      secret_scanning_push_protection: { status: 'enabled' },
    },
  });

  await change('PUT', 'repos/{owner}/{repo}/private-vulnerability-reporting');

  await change('PUT', 'repos/{owner}/{repo}/actions/permissions/fork-pr-contributor-approval', {
    approval_policy: 'all_external_contributors',
  });
}

const [repository, person] = await Promise.all([
  read('repos/{owner}/{repo}', REPOSITORY),
  read('user', PERSON),
]);

await applyMergeSettings();
await applyRulesets();
await applyActionsSettings();
await applyEnvironment('signing', []);
await applyEnvironment('release', [{ id: person.id, type: 'User' }]);
await change('PUT', 'repos/{owner}/{repo}/immutable-releases');
await change('PUT', 'repos/{owner}/{repo}/vulnerability-alerts');

if (repository.private) {
  stdout.write(
    'The repository is private. Run this again when it is public, for the settings that need it.\n',
  );
} else {
  await applyPublicSettings();
}
