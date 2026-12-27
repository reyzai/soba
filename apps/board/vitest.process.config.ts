import { createProcessConfig } from '@soba/test-config';
import { defineConfig } from 'vitest/config';

export default defineConfig(createProcessConfig(['{dev,share}/**/*.process.test.ts']));
