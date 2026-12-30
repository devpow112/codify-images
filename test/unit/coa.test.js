import { describe, it } from 'node:test';
import { execute, silenceOutput } from '../helpers.js';
import assert from 'node:assert/strict';
import { InvalidArgumentError } from 'commander';
import { resolve } from 'node:path';

const testInputs = [{
  path: '../../.github/',
  type: Error,
  message: /no images available/
}, {
  path: 'not a path',
  type: InvalidArgumentError,
  message: /Must exist\./
}, {
  path: './coa.test.js',
  type: InvalidArgumentError,
  message: /Must be directory\./
}];

describe('coa', () => {
  silenceOutput();

  describe('errors', () => {
    describe('with bad banner', () => {
      for (const banner of ['', '   ']) {
        it(banner ? '[whitespace]' : '[empty string]', async () => {
          await assert.rejects(
            execute(['--banner', banner]),
            InvalidArgumentError
          );
        });
      }
    });

    describe('with bad output extension', () => {
      for (const [es, extension] of [[5, 'mjs'], [6, 'cjs'], [6, '../js']]) {
        it(`${extension} with ES ${es}`, async () => {
          await assert.rejects(
            execute(['--es', es, '--extension', extension]),
            InvalidArgumentError
          );
        });
      }
    });

    describe('with bad input path', () => {
      for (const input of testInputs) {
        it(input.path, async () => {
          await assert.rejects(
            execute([], resolve(import.meta.dirname, input.path)),
            err => {
              assert.ok(err instanceof input.type);
              assert.match(err.message, input.message);

              return true;
            }
          );
        });
      }
    });

    describe('with bad indent count', () => {
      for (const indent of ['not a number', '-1', '']) {
        it(`${indent || '[empty string]'}`, async () => {
          await assert.rejects(
            execute(['--indent-count', indent]),
            InvalidArgumentError
          );
        });
      }
    });

    describe('with bad es version', () => {
      for (const es of ['not a number', '-1', '4', '']) {
        it(`${es || '[empty string]'}`, async () => {
          await assert.rejects(
            execute(['--es', es]),
            InvalidArgumentError
          );
        });
      }
    });
  });
});
