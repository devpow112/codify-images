import { describe, it } from 'node:test';
import { execute, silenceOutput, svgModes, verifyImages } from '../helpers.js';
import { readFile, rm, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const tempPath = resolve(import.meta.dirname, '.temp/');
const testCLIOptions = [];

for (const es of [5, 6]) {
  for (const svgMode of svgModes) {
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

const validate = async options => {
  const es = options.es ?? 6;
  const banner = options.banner ?? true;
  const quoteType = options.doubleQuotes ? '"' : '\'';
  const outputFilePath = resolve(
    options.output, `images.${options.extension ?? 'js'}`
  );
  const fileData = (await readFile(outputFilePath)).toString().split('\n');

  assert.equal(fileData.pop(), '');

  if (banner) {
    assert.equal(fileData.shift(), '// auto-generated');
  }

  if (es === 6) {
    const regex = new RegExp(
      `^export const \\w+ = ${quoteType}data:image\\/.+[;,].+${quoteType};$`
    );

    for (const line of fileData) {
      assert.match(line, regex);
    }
  } else {
    assert.equal(fileData.shift(), 'module.exports = {');
    assert.equal(fileData.pop(), '};');

    const indent = (options.indentType ?? 'tab') === 'tab' ? '\t' : ' ';
    const linePattern =
      `^${indent}\\w+: ${quoteType}data:image\\/.+${quoteType}`;

    for (const [index, line] of fileData.entries()) {
      const ending = index === fileData.length - 1 ? '' : ',';

      assert.match(line, new RegExp(`${linePattern}${ending}$`));
    }
  }

  // keep generated .js files from inheriting this package's module type
  await writeFile(
    resolve(options.output, 'package.json'),
    JSON.stringify({ type: es === 5 ? 'commonjs' : 'module' })
  );

  const images = await import(pathToFileURL(outputFilePath).href);

  verifyImages(es === 5 ? images.default : images, options.svgMode);
};

const generate = async options => {
  const output = resolve(tempPath, options.output);

  await rm(output, { force: true, recursive: true });
  await execute([...options.args ?? [], '--output', output]);
  await validate({ ...options, output });
};

describe('coa', () => {
  silenceOutput();

  describe('generates', () => {
    it('with defaults', async () => {
      await generate({ output: 'defaults' });
    });

    describe('with explicit output extensions', () => {
      for (const [es, extension] of [[5, 'cjs'], [6, 'mjs']]) {
        it(`with explicit ${extension} output`, async () => {
          await generate({
            output: `explicit-${extension}`,
            args: ['--extension', extension, '--es', es],
            es,
            extension
          });
        });
      }
    });

    describe('with options', () => {
      for (const option of testCLIOptions) {
        it(option.argsString, async () => {
          await generate(option);
        });
      }
    });
  });
});
