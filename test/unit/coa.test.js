import * as expectedImages from '../assets/images.js';
import { Command, InvalidArgumentError } from 'commander';
import { readFile, rm } from 'fs/promises';
import assert from 'node:assert/strict';
import { resolve } from 'path';
import { setUpProgram } from '../../src/coa.js';

const excludeKeys = [
  'testSvgBase64',
  'testSvgUri',
  'testSvgMini',
  'testSvgMiniSrcset'
];
const expectedKeys = [...Object.keys(expectedImages), 'testSvg'].filter(
  e => !excludeKeys.includes(e)
).sort();

const testCLIOptions = [];

for (const es of [5, 6]) {
  for (const svgMode of ['base64', 'uri', 'mini', 'mini-srcset']) {
    for (const banner of [true, false]) {
      for (const doubleQuotes of [true, false]) {
        for (const indentType of ['space', 'tab']) {
          const args = [
            '--es',
            es,
            '--svg-mode',
            svgMode,
            '--indent-type',
            indentType
          ];

          if (!banner) {
            args.push('--no-banner');
          }

          if (doubleQuotes) {
            args.push('--double-quotes');
          }

          const output = [es, svgMode, banner, doubleQuotes, indentType];

          testCLIOptions.push({
            output: output.join('/'),
            args,
            argsString: args.join(' '),
            doubleQuotes,
            svgMode,
            banner,
            indentType,
            es
          });
        }
      }
    }
  }
}

const testInputs = [{
  path: '../../.github/',
  type: Error
}, {
  path: 'not a path',
  type: InvalidArgumentError
}, {
  path: './coa.test.js',
  type: InvalidArgumentError
}];

const execute = async options => {
  const program = new Command();

  setUpProgram(program);

  program
    .exitOverride(() => { })
    .configureOutput({
      writeOut: () => { },
      writeErr: () => { }
    });

  options = options ?? {};
  options.args = options.args ?? [];
  options.banner = options.banner ?? true;
  options.input = resolve(__dirname, options.input ?? '../assets/');

  if (options.output) {
    options.output = resolve(__dirname, '.temp/', options.output);
    options.args.push('--output', options.output);

    await rm(options.output, { force: true, recursive: true });
  }

  options.args.push(options.input);

  await program.parseAsync(['node', 'codify-images', ...options.args]);
};

const validate = async options => {
  options = options ?? {};
  options.es = options.es ?? 6;
  options.banner = options.banner ?? true;
  options.doubleQuotes = options.doubleQuotes ?? false;
  options.indentType = options.indentType ?? 'tab';

  const outputFilePath = resolve(
    options.output, `images.${options.extension ?? 'js'}`
  );
  let fileData = await readFile(outputFilePath);

  fileData = fileData.toString().split('\n');

  assert.equal(fileData.pop(), '');

  if (options.banner) {
    assert.equal(fileData.shift(), '// auto-generated');
  }

  const quoteType = options.doubleQuotes ? '"' : '\'';

  if (options.es === 6) {
    const regex = new RegExp(
      `^export const \\w+ = ${quoteType}data:image\\/.+[;,].+${quoteType};$`
    );

    for (const line of fileData) {
      assert.match(line, regex);
    }
  } else {
    assert.equal(fileData.shift(), 'module.exports = {');
    assert.equal(fileData.pop(), '};');

    const indent = options.indentType === 'tab' ? '\t' : ' ';
    const regex = new RegExp(
      `^${indent}\\w+: ${quoteType}data:image\\/.+${quoteType}(?:,)$`
    );

    for (const line of fileData) {
      assert.match(line, regex);
    }
  }

  let images = await import(outputFilePath);

  assert.equal(typeof images, 'object');

  if (options.es === 5) {
    assert.deepEqual(
      Object.keys(images).sort(),
      [...expectedKeys, 'default'].sort()
    );

    images = images.default;
  }

  assert.deepEqual(Object.keys(images).sort(), expectedKeys);

  for (const expectedKey of expectedKeys) {
    if (expectedKey === 'testSvg') {
      if (options.svgMode === 'uri') {
        assert.equal(images[expectedKey], expectedImages.testSvgUri);
      } else if (options.svgMode === 'mini') {
        assert.equal(images[expectedKey], expectedImages.testSvgMini);
      } else if (options.svgMode === 'mini-srcset') {
        assert.equal(images[expectedKey], expectedImages.testSvgMiniSrcset);
      } else {
        assert.equal(images[expectedKey], expectedImages.testSvgBase64);
      }
    } else {
      assert.equal(images[expectedKey], expectedImages[expectedKey]);
    }
  }
};

const consoleLog = global.console.log;
const consoleError = global.console.error;
const processExit = global.process.exit;

describe('coa', function() {
  this.timeout(1000);
  this.slow(500);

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

  describe('generates', () => {
    it('with defaults', async () => {
      const options = { output: 'defaults' };

      await execute(options);
      await validate(options);
    });

    describe('with explicit output extensions', () => {
      for (const [es, extension] of [[5, 'cjs'], [6, 'mjs']]) {
        it(`with explicit ${extension} output`, async () => {
          const options = {
            output: `explicit-${extension}`,
            args: ['--extension', extension, '--es', es],
            es,
            extension
          };

          await execute(options);
          await validate(options);
        });
      }
    });

    describe('with options', () => {
      for (const option of testCLIOptions) {
        it(option.argsString, async () => {
          await execute(option);
          await validate(option);
        });
      }
    });
  });

  describe('errors', () => {
    describe('with bad output extension', () => {
      for (const [es, extension] of [[5, 'mjs'], [6, 'cjs'], [6, '../js']]) {
        it(`${extension} with ES ${es}`, async () => {
          const options = {
            output: 'invalid-extension',
            args: ['--es', es, '--extension', extension]
          };

          await assert.rejects(execute(options), InvalidArgumentError);
        });
      }
    });

    describe('with bad input path', () => {
      for (const input of testInputs) {
        it(input.path, async () => {
          const options = { input: input.path };

          await assert.rejects(execute(options), input.type);
        });
      }
    });

    describe('with bad indent count', () => {
      for (const indent of ['not a number', '-1', '']) {
        it(`${indent || '[empty string]'}`, async () => {
          const options = { args: ['--indent-count', indent] };

          await assert.rejects(execute(options), InvalidArgumentError);
        });
      }
    });

    describe('with bad es version', () => {
      for (const es of ['not a number', '-1', '4', '']) {
        it(`${es || '[empty string]'}`, async () => {
          const options = { args: ['--es', es] };

          await assert.rejects(execute(options), InvalidArgumentError);
        });
      }
    });
  });
});
