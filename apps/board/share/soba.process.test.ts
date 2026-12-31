import { describe, expect } from 'vitest';

import { it } from '#test/share/setup-scene.fixture.ts';

const COMMANDS = [
  'check-flows',
  'delete',
  'deploy',
  'link',
  'mcp',
  'publish',
  'setup',
  'share',
  'start',
  'texts',
];

describe.concurrent('the help', () => {
  it.for([[], ['--help'], ['-h']])('lists each command for %j', async (args, { project }) => {
    const { code, output } = await project.run(args);

    for (const command of COMMANDS) {
      expect(output).toContain(`\n  ${command} `);
    }

    expect(code).toBe(0);
  });

  it.for(COMMANDS)('describes soba %s, and starts nothing', async (command, { project }) => {
    const { code, output } = await project.run([command, '--help']);

    expect(output).toContain(`\n\nnpx -y @reyzai/soba@latest ${command}`);
    expect(output).toContain('--help');
    expect(code).toBe(0);
  });

  it('wins over the other options', async ({ account, project }) => {
    const { code, output } = await project.run(['setup', '--yes', '--help']);

    expect(output).toContain('--allow <domain or address>');
    expect(code).toBe(0);
    expect(account.writes).toStrictEqual([]);
  });
});

describe.concurrent('a wrong word', () => {
  it.for(COMMANDS)('stops soba %s at an unknown option', async (command, { project }) => {
    const { code, output } = await project.run([command, '--sever=https://design.example.com']);

    expect(output).toBe(
      `Unknown option '--sever'\nTo see the help, run: npx -y @reyzai/soba@latest ${command} --help\n`,
    );

    expect(code).toBe(1);
  });

  it('stops an option without its value', async ({ project }) => {
    const { code, output } = await project.run(['share', '--server']);

    expect(output).toContain("Option '--server <value>' argument missing");
    expect(code).toBe(1);
  });

  it('stops at an unknown command', async ({ project }) => {
    const { code, output } = await project.run(['deplay']);

    expect(output).toBe(
      'Soba has no command "deplay".\nTo see the help, run: npx -y @reyzai/soba@latest --help\n',
    );

    expect(code).toBe(1);
  });
});
