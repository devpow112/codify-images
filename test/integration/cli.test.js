import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { assetsPath } from '../helpers.js';
import { execFile } from 'node:child_process';
import packageJson from '../../package.json' with { type: 'json' };
import { promisify } from 'node:util';
import { resolve } from 'node:path';

const cliPath = resolve(import.meta.dirname, '../../src/cli.js');
const execFileAsync = promisify(execFile);

const run = (...args) => execFileAsync(process.execPath, [cliPath, ...args]);

describe('cli', () => {
  it('outputs version', async () => {
    const { stdout } = await run('--version');

    assert.equal(stdout.trim(), packageJson.version);
  });

  describe('errors', () => {
    it('with mismatched output extension', async () => {
      await assert.rejects(
        run('--es', '5', '--extension', 'mjs', assetsPath),
        { code: 1 }
      );
    });
  });
});
