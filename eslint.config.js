import { nodeConfigs, testNodeConfigs } from '@devpow112/eslint-config';
import { defineConfig } from 'eslint/config';
import { includeIgnoreFile } from '@eslint/compat';
import { join } from 'node:path';

const gitignorePath = join(import.meta.dirname, '.gitignore');

export default defineConfig([
  includeIgnoreFile(gitignorePath),
  ...nodeConfigs,
  ...testNodeConfigs
]);
