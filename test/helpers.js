import * as expectedImages from './assets/images.js';
import { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { Command } from 'commander';
import { resolve } from 'node:path';
import { setUpProgram } from '../src/coa.js';

const excludeKeys = [
  'testSvgBase64',
  'testSvgUri',
  'testSvgMini',
  'testSvgMiniSrcset'
];

export const assetsPath = resolve(import.meta.dirname, 'assets/');
export const svgModes = ['base64', 'uri', 'mini', 'mini-srcset'];
export const expectedKeys = [...Object.keys(expectedImages), 'testSvg'].filter(
  e => !excludeKeys.includes(e)
).sort();

export const verifyImages = (images, svgMode) => {
  assert.equal(typeof images, 'object');
  assert.deepEqual(Object.keys(images).sort(), expectedKeys);

  for (const expectedKey of expectedKeys) {
    if (expectedKey === 'testSvg') {
      if (svgMode === 'uri') {
        assert.equal(images[expectedKey], expectedImages.testSvgUri);
      } else if (svgMode === 'mini') {
        assert.equal(images[expectedKey], expectedImages.testSvgMini);
      } else if (svgMode === 'mini-srcset') {
        assert.equal(images[expectedKey], expectedImages.testSvgMiniSrcset);
      } else {
        assert.equal(images[expectedKey], expectedImages.testSvgBase64);
      }
    } else {
      assert.equal(images[expectedKey], expectedImages[expectedKey]);
    }
  }
};

export const execute = async (args = [], input = assetsPath) => {
  const program = new Command();

  setUpProgram(program);

  program
    .exitOverride(() => { })
    .configureOutput({
      writeOut: () => { },
      writeErr: () => { }
    });

  await program.parseAsync(['node', 'codify-images', ...args, input]);
};

export const silenceOutput = () => {
  const consoleLog = global.console.log;
  const consoleError = global.console.error;
  const processExit = global.process.exit;

  before(() => {
    const noop = () => { };

    global.console.log = noop;
    global.console.error = noop;
    global.process.exit = noop;
  });

  after(() => {
    global.console.log = consoleLog;
    global.console.error = consoleError;
    global.process.exit = processExit;
  });
};
