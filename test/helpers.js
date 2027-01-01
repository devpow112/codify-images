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

const getExpectedSvg = svgMode => {
  if (svgMode === 'uri') {
    return expectedImages.testSvgUri;
  } else if (svgMode === 'mini') {
    return expectedImages.testSvgMini;
  } else if (svgMode === 'mini-srcset') {
    return expectedImages.testSvgMiniSrcset;
  }

  return expectedImages.testSvgBase64;
};

const decodeSvgDataUri = (dataUri, svgMode) => {
  if (!svgMode || svgMode === 'base64') {
    const base64Prefix = 'data:image/svg+xml;base64,';

    assert.ok(dataUri.startsWith(base64Prefix));

    return Buffer.from(dataUri.slice(base64Prefix.length), 'base64')
      .toString('utf-8');
  }

  const uriPrefix = 'data:image/svg+xml,';

  assert.ok(dataUri.startsWith(uriPrefix));

  if (svgMode === 'mini') {
    assert.ok(dataUri.includes(' '));
  } else {
    assert.ok(!dataUri.includes(' '));
  }

  return decodeURIComponent(dataUri.slice(uriPrefix.length));
};

export const verifyImages = (images, svgMode, { optimized = false } = {}) => {
  assert.equal(typeof images, 'object');
  assert.deepEqual(Object.keys(images).sort(), expectedKeys);

  for (const expectedKey of expectedKeys) {
    if (expectedKey === 'testSvg') {
      const unoptimized = getExpectedSvg(svgMode);

      if (!optimized) {
        assert.equal(images[expectedKey], unoptimized);
      } else {
        const svgData = images[expectedKey];
        const decoded = decodeSvgDataUri(svgData, svgMode);
        const xmlnsPattern =
          /^<svg\b[^>]*xmlns=['"]http:\/\/www\.w3\.org\/2000\/svg['"]/;

        assert.ok(svgData.length < unoptimized.length);
        assert.doesNotMatch(svgData, /[\r\n]/);
        assert.ok(!decoded.includes('      <path'));
        assert.ok(!decoded.includes(' />'));
        assert.match(decoded, xmlnsPattern);
        assert.match(decoded, /viewBox=['"]0 0 100 100['"]/);
        assert.match(decoded, /fill=['"]green['"]/);
        assert.ok(decoded.endsWith('</svg>'));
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
