import { after, before, describe, it } from 'node:test';
import { codifyImages, codifyImagesSync } from '../../src/codify-images.js';
import { copyFile, mkdir, rm } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { assetsPath } from '../helpers.js';
import { resolve } from 'node:path';

const tempPath = resolve(import.meta.dirname, '.temp/codify-images/');
const options = { ignoreUnsupportedTypes: false };

describe('codify-images', () => {
  describe('skips directories', () => {
    before(async () => {
      await mkdir(resolve(tempPath, 'folder.png'), { recursive: true });
      await copyFile(
        resolve(assetsPath, 'test.png'),
        resolve(tempPath, 'test.png')
      );
    });

    after(async () => {
      await rm(tempPath, { recursive: true, force: true });
    });

    it('async', async () => {
      const images = await codifyImages(tempPath, options);

      assert.deepEqual(Object.keys(images), ['testPng']);
    });

    it('sync', () => {
      const images = codifyImagesSync(tempPath, options);

      assert.deepEqual(Object.keys(images), ['testPng']);
    });
  });
});
