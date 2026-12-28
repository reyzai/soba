import type { Application } from './access-application.ts';
import type { Policy } from './access-policies.ts';
import type { AccessGroups } from './access-rules.ts';

import { OpenRuleFinder, TEAM_ONLY, UNCHANGED_BY_LOGIN } from './access-rules.ts';

const RUN_AGAIN = 'in the Zero Trust dashboard, and run the command again.';

// The part of a policy that lets a stranger in, in the words of Cloudflare.
function describeOpening(policy: Policy, groups: AccessGroups): string | undefined {
  if (policy.decision === 'deny') {
    return undefined;
  }

  if (policy.decision === 'bypass') {
    return 'its action is Bypass';
  }

  const rule = new OpenRuleFinder(groups, TEAM_ONLY).findRule(policy);

  return rule && `its rule is ${JSON.stringify(rule)}`;
}

// One such policy opens the boards, also beside another one with the people of the team.
function refuseOpenPolicy({ name, policies }: Application, groups: AccessGroups): void {
  for (const policy of policies) {
    const opening = describeOpening(policy, groups);

    if (opening !== undefined) {
      throw new Error(
        `The policy "${policy.name ?? policy.id}" of the Access application "${name}" lets strangers in: ${opening}. Change or remove it ${RUN_AGAIN}`,
      );
    }
  }
}

function refusePublicPath({ destinations, name }: Application): void {
  const open = destinations.find(({ overrides = [] }) => overrides.length > 0);

  if (open !== undefined) {
    throw new Error(
      `The Access application "${name}" asks for no sign-in at a part of ${open.uri ?? 'a host'}: ${JSON.stringify(open.overrides)}. Remove it under "Manage public paths" ${RUN_AGAIN}`,
    );
  }
}

// Refuses an application that lets in a person whom the team did not name.
export function refuseOpenApplication(application: Application, groups: AccessGroups): void {
  refuseOpenPolicy(application, groups);
  refusePublicPath(application);
}

/*
 * An application without chosen login methods takes each one of the account. Until now, a rule such as "everyone"
 * could mean the members of the account. With a new login method, it means each person.
 */
export function refuseOpeningByLogin(
  applications: readonly Application[],
  groups: AccessGroups,
): void {
  const finder = new OpenRuleFinder(groups, UNCHANGED_BY_LOGIN);

  for (const { allowed_idps: methods = [], name, policies } of applications) {
    const open = policies.find(
      (policy) => policy.decision === 'allow' && finder.findRule(policy) !== undefined,
    );

    if (methods.length === 0 && open !== undefined) {
      throw new Error(
        `The Access application "${name}" takes every login method, and its policy "${open.name ?? open.id}" lets everybody in who can sign in. The login method One-time PIN would open it to each person with an email address. Choose its login methods, or change its policy, ${RUN_AGAIN}`,
      );
    }
  }
}
