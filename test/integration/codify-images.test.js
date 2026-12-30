import { after, before, describe, it, mock } from 'node:test';
import { assetsPath, execute, silenceOutput } from '../helpers.js';
import { codifyImages, codifyImagesSync } from '../../src/codify-images.js';
import { copyFile, mkdir, rm } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { DuplicateNameError } from '../../src/errors.js';
import { resolve } from 'node:path';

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
});
