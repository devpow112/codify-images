import { after, before, describe, it, mock } from 'node:test';
import { assetsPath, execute, silenceOutput } from '../helpers.js';
import { codifyImages, codifyImagesSync } from '../../src/codify-images.js';
import { copyFile, mkdir, rm, writeFile } from 'node:fs/promises';
import {
  DuplicateNameError,
  SvgOptimizationError
} from '../../src/errors.js';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';

const brokenSvgPath = resolve(import.meta.dirname, '.temp/broken-svg/');
const customSvgPath = resolve(import.meta.dirname, '.temp/custom-svg/');
const directoriesPath = resolve(import.meta.dirname, '.temp/codify-images/');
const tempPath = resolve(import.meta.dirname, '.temp/duplicate-names/');
const filePaths = ['test-image.png', 'test_image.png'].map(
  file => resolve(tempPath, file)
);
const expectedKeys = ['otherImage', 'testImagePng'];
const invalidNames = [
  undefined,
  '',
  '1image',
  'other-image',
  'class',
  '__proto__',
  'testImagePng'
];

describe('codify-images', () => {
  describe('skips directories', () => {
    const options = { ignoreUnsupportedTypes: false };

    before(async () => {
      await mkdir(resolve(directoriesPath, 'folder.png'), { recursive: true });
      await copyFile(
        resolve(assetsPath, 'test.png'),
        resolve(directoriesPath, 'test.png')
      );
    });

    after(async () => {
      await rm(directoriesPath, { recursive: true, force: true });
    });

    it('async', async () => {
      const images = await codifyImages(directoriesPath, options);

      assert.deepEqual(Object.keys(images), ['testPng']);
    });

    it('sync', () => {
      const images = codifyImagesSync(directoriesPath, options);

      assert.deepEqual(Object.keys(images), ['testPng']);
    });
  });

  describe('duplicate names', () => {
    silenceOutput();

    before(async () => {
      await mkdir(tempPath, { recursive: true });

      for (const filePath of filePaths) {
        await copyFile(resolve(assetsPath, 'test.png'), filePath);
      }
    });

    after(async () => {
      await rm(tempPath, { recursive: true, force: true });
    });

    describe('without resolver', () => {
      it('async', async () => {
        await assert.rejects(codifyImages(tempPath), DuplicateNameError);
      });

      it('sync', () => {
        assert.throws(() => codifyImagesSync(tempPath), DuplicateNameError);
      });

      it('cli', async () => {
        await assert.rejects(execute([], tempPath), DuplicateNameError);
      });
    });

    describe('with resolver', () => {
      it('async', async () => {
        const resolveDuplicateName = mock.fn(() => 'otherImage');
        const images = await codifyImages(tempPath, { resolveDuplicateName });
        const { calls } = resolveDuplicateName.mock;

        assert.equal(calls.length, 1);

        const [path, name, existingPath] = calls[0].arguments;

        assert.deepEqual(Object.keys(images).sort(), expectedKeys);
        assert.equal(name, 'testImagePng');
        assert.deepEqual([path, existingPath].sort(), [...filePaths].sort());
      });

      it('sync', () => {
        const resolveDuplicateName = mock.fn(() => 'otherImage');
        const images = codifyImagesSync(tempPath, { resolveDuplicateName });

        assert.deepEqual(Object.keys(images).sort(), expectedKeys);
        assert.equal(resolveDuplicateName.mock.callCount(), 1);
      });

      for (const name of invalidNames) {
        it(`rejects ${JSON.stringify(name) ?? 'undefined'}`, () => {
          const options = { resolveDuplicateName: () => name };

          assert.throws(
            () => codifyImagesSync(tempPath, options),
            err => {
              assert.ok(err instanceof DuplicateNameError);
              assert.match(err.message, /replacement .+ is not a valid/);

              return true;
            }
          );
        });
      }
    });
  });

  describe('svg optimization', () => {
    const rawSvg = [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">',
      '  <!-- removable comment -->',
      '  <rect width="10" height="10" fill="red" />',
      '</svg>',
      ''
    ].join('\n');
    const malformedCases = [
      [
        'unclosed child tag',
        '<svg xmlns="http://www.w3.org/2000/svg"><g></svg>'
      ],
      ['empty file', ''],
      ['whitespace only', '   \n'],
      ['truncated root tag', '<svg viewBox="0 0 10'],
      [
        'comment then truncated attribute',
        '<!-- license --><svg id="unclosed'
      ],
      [
        'trailing unclosed comment',
        '<svg xmlns="http://www.w3.org/2000/svg"/><!-- unclosed'
      ],
      [
        'trailing unclosed processing instruction',
        '<svg xmlns="http://www.w3.org/2000/svg"/><?pi unclosed'
      ],
      ['non-svg root element', '<div>hello</div>']
    ];

    silenceOutput();

    before(async () => {
      await mkdir(customSvgPath, { recursive: true });
      await mkdir(brokenSvgPath, { recursive: true });
      await writeFile(resolve(customSvgPath, 'icon.svg'), rawSvg, 'utf-8');
      await writeFile(
        resolve(customSvgPath, 'empty-valid.svg'),
        '<svg xmlns="http://www.w3.org/2000/svg"/>',
        'utf-8'
      );
      await writeFile(
        resolve(brokenSvgPath, 'broken.svg'),
        '<svg xmlns="http://www.w3.org/2000/svg"><g></svg>',
        'utf-8'
      );
    });

    after(async () => {
      await rm(customSvgPath, { recursive: true, force: true });
      await rm(brokenSvgPath, { recursive: true, force: true });
    });

    it('strips comments by default when optimizeSvg is true', async () => {
      const images = await codifyImages(
        customSvgPath,
        { optimizeSvg: true, svgMode: 'uri' }
      );
      const decoded = decodeURIComponent(
        images.iconSvg.slice('data:image/svg+xml,'.length)
      );

      assert.ok(!decoded.includes('removable comment'));
      assert.ok(decoded.includes('fill="red"'));
      assert.equal(
        decodeURIComponent(
          images.emptyValidSvg.slice('data:image/svg+xml,'.length)
        ),
        '<svg xmlns="http://www.w3.org/2000/svg"/>'
      );
    });

    it('respects custom SVGO configuration objects', () => {
      const images = codifyImagesSync(
        customSvgPath,
        {
          optimizeSvg: {
            js2svg: { pretty: true },
            path: 'ignored-override.svg',
            plugins: [
              'prefixIds',
              {
                name: 'preset-default',
                params: { overrides: { removeComments: false } }
              }
            ]
          },
          svgMode: 'uri'
        }
      );
      const decoded = decodeURIComponent(
        images.iconSvg.slice('data:image/svg+xml,'.length)
      );

      assert.doesNotMatch(images.iconSvg, /[\r\n]/);
      assert.ok(decoded.includes('removable comment'));
    });

    describe('malformed svg errors', () => {
      it('async', async () => {
        await assert.rejects(
          codifyImages(brokenSvgPath, { optimizeSvg: true }),
          err => {
            assert.ok(err instanceof SvgOptimizationError);
            assert.match(err.message, /broken\.svg/);
            assert.ok(err.nestedError instanceof Error);

            return true;
          }
        );
      });

      it('cli', async () => {
        await assert.rejects(
          execute(['--optimize-svg'], brokenSvgPath),
          SvgOptimizationError
        );
      });

      for (const [label, content] of malformedCases) {
        it(`rejects ${label}`, async () => {
          const caseDir = resolve(
            brokenSvgPath,
            label.replaceAll(/\s+/g, '-')
          );

          await mkdir(caseDir, { recursive: true });
          await writeFile(resolve(caseDir, 'bad.svg'), content, 'utf-8');

          assert.throws(
            () => codifyImagesSync(caseDir, { optimizeSvg: true }),
            err => {
              assert.ok(err instanceof SvgOptimizationError);
              assert.match(err.message, /bad\.svg/);
              assert.ok(err.nestedError instanceof Error);

              return true;
            }
          );
        });
      }
    });
  });
});
