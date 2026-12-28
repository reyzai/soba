#!/usr/bin/env node
import { argv } from 'node:process';

// A command reads its own arguments, and only its own packages load.
const [name = ''] = argv.splice(2, 1);

switch (name) {
  case 'check-flows': {
    await import('./check-flows.ts');
    break;
  }

  case 'delete': {
    await import('./delete.ts');
    break;
  }

  case 'link': {
    await import('./link.ts');
    break;
  }

  case 'mcp': {
    await import('./mcp.ts');
    break;
  }

  case 'publish': {
    await import('./publish.ts');
    break;
  }

  case 'share': {
    await import('./share.ts');
    break;
  }

  case 'start': {
    await import('./start.ts');
    break;
  }

  case 'texts': {
    await import('./publish-texts.ts');
    break;
  }

  default: {
    process.stderr.write(
      'Give a command: soba start | share | publish | delete | link | texts | check-flows | mcp\n',
    );

    process.exitCode = 1;
  }
}
