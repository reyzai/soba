import type { DummyRule } from 'oxlint';

interface EntitySelector {
  readonly element?: { readonly captured: Readonly<Record<string, string>>; readonly type: string };
  readonly module?: { readonly source: string };
}

interface Policy {
  readonly disallow: { readonly to: readonly EntitySelector[] };
  readonly from: {
    readonly element: {
      readonly captured?: Readonly<Record<string, string>>;
      readonly fileInternalPath?: string;
      readonly type: string;
    };
  };
  readonly message: string;
}

const APP = { element: { captured: { workspace: '*' }, type: 'app' } };

// An import that resolves to no file keeps its specifier as the module source, so a policy refuses both forms.
function limitPackages(workspace: string, allowed: string, reason: string): Policy {
  return {
    disallow: {
      to: [
        APP,
        { element: { captured: { workspace: `!(${allowed})` }, type: 'package' } },
        { module: { source: `@soba/!(${allowed})` } },
      ],
    },
    from: { element: { captured: { workspace }, fileInternalPath: 'src/**', type: 'package' } },
    message: reason,
  };
}

const POLICIES: readonly Policy[] = [
  {
    disallow: { to: [APP] },
    from: { element: { type: 'package' } },
    message: 'A package never imports an app.',
  },
  limitPackages(
    'ui',
    'ui|avatar-palette',
    'A component takes its texts as props. It knows no other package than the avatar palette.',
  ),
  limitPackages('avatar-palette', 'avatar-palette', 'The avatar palette depends on no package.'),
  limitPackages(
    'bridge',
    'bridge',
    'A team loads the bridge into its Storybook, so it stands alone.',
  ),
  limitPackages('config', 'config', 'The schema of the settings depends on no package.'),
];

export const IMPORT_BOUNDARIES = [
  'error',
  {
    checkAllOrigins: true,
    checkInternals: true,
    checkUnknownLocals: true,
    default: 'allow',
    policies: POLICIES,
  },
] satisfies DummyRule;
