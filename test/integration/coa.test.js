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
    const expectedBanner = options.expectedBanner ?? ['// auto-generated'];

    for (const line of expectedBanner) {
      assert.equal(fileData.shift(), line);
    }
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

  verifyImages(
    es === 5 ? images.default : images,
    options.svgMode,
    { optimized: options.optimized === true }
  );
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

    describe('with --optimize-svg', () => {
      for (const es of [5, 6]) {
        for (const svgMode of svgModes) {
          it(`--es ${es} --svg-mode ${svgMode} --optimize-svg`, async () => {
            await generate({
              output: `optimized/${es}/${svgMode}`,
              args: ['--es', es, '--svg-mode', svgMode, '--optimize-svg'],
              es,
              svgMode,
              optimized: true
            });
          });
        }
      }
    });

    describe('with custom banner', () => {
      const bannerCases = [{
        name: 'plain single line',
        args: ['--banner', 'custom banner'],
        expectedBanner: ['// custom banner']
      }, {
        name: 'short option',
        args: ['-b', 'short banner'],
        expectedBanner: ['// short banner']
      }, {
        name: 'existing line comment',
        args: ['--banner', '// custom comment'],
        expectedBanner: ['// custom comment']
      }, {
        name: 'block comment',
        args: ['--banner', '/* custom block */'],
        expectedBanner: ['/* custom block */']
      }, {
        name: 'multi-line plain text',
        args: ['--banner', 'line 1\nline 2'],
        expectedBanner: ['// line 1', '// line 2']
      }, {
        name: 'multi-line CRLF',
        args: ['--banner', 'line 1\r\nline 2'],
        expectedBanner: ['// line 1', '// line 2']
      }, {
        name: 'multi-line lone CR',
        args: ['--banner', 'line 1\rthrow new Error()'],
        expectedBanner: ['// line 1', '// throw new Error()']
      }, {
        name: 'multi-line line separator',
        args: ['--banner', 'line 1\u2028throw new Error()'],
        expectedBanner: ['// line 1', '// throw new Error()']
      }, {
        name: 'multi-line paragraph separator',
        args: ['--banner', 'line 1\u2029throw new Error()'],
        expectedBanner: ['// line 1', '// throw new Error()']
      }, {
        name: 'multi-line mixed comments',
        args: ['--banner', '// line 1\nline 2'],
        expectedBanner: ['// line 1', '// line 2']
      }, {
        name: 'multi-line block comment',
        args: ['--banner', '/*\n * line 1\n * line 2\n */'],
        expectedBanner: ['/*', ' * line 1', ' * line 2', ' */']
      }, {
        name: 'short slash-star-slash',
        args: ['--banner', '/*/'],
        expectedBanner: ['// /*/']
      }, {
        name: 'unclosed block comment',
        args: ['--banner', '/* unclosed'],
        expectedBanner: ['// /* unclosed']
      }, {
        name: 'multiple block comment delimiters',
        args: ['--banner', '/* a */ /* b */'],
        expectedBanner: ['// /* a */ /* b */']
      }, {
        name: 'with ES 5',
        args: ['--es', 5, '--banner', 'custom es5'],
        es: 5,
        expectedBanner: ['// custom es5']
      }, {
        name: 'overridden by --no-banner',
        args: ['--banner', 'custom banner', '--no-banner'],
        banner: false
      }, {
        name: 'overriding --no-banner',
        args: ['--no-banner', '--banner', 'custom banner'],
        expectedBanner: ['// custom banner']
      }];

      for (const bannerCase of bannerCases) {
        it(bannerCase.name, async () => {
          const slug = bannerCase.name.replaceAll(/\s+/g, '-');

          await generate({
            output: `banner-${slug}`,
            args: [...bannerCase.args],
            es: bannerCase.es,
            banner: bannerCase.banner,
            expectedBanner: bannerCase.expectedBanner
          });
        });
      }
    });
  });
});
