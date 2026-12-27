import config from './client/soba.config.json' with { type: 'json' };

// The code of the board reads the settings when it loads, so this file comes before it.
Object.assign(globalThis, { sobaConfig: config });
