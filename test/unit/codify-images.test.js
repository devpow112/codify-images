import * as codify from '../../src/codify-images.js';
import * as errors from '../../src/errors.js';
import {
  assetsPath,
  expectedKeys,
  svgModes,
  verifyImages
} from '../helpers.js';
import { codifyImages, codifyImagesSync } from '../../src/codify-images.js';
import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';

const { InvalidPathError, InvalidSvgModeError, UnsupportedTypeError } = errors;
const invalidAssetPath = 'not a path';
const invalidOptions = 'not options';

describe('codify-images', () => {
  describe('async', () => {
    describe('generates', () => {
      it('with defaults', async () => {
        verifyImages(await codifyImages(assetsPath));
      });

      describe('with svg', () => {
        for (const mode of svgModes) {
          it(`mode '${mode}'`, async () => {
            const images = await codifyImages(assetsPath, { svgMode: mode });

            verifyImages(images, mode);
          });
        }
      });
    });

    describe('errors', () => {
      it('with invalid svg mode', async () => {
        await assert.rejects(
          codifyImages(assetsPath, { svgMode: 'not a mode' }),
          InvalidSvgModeError
        );
      });

      it('with invalid path', async () => {
        await assert.rejects(
          codifyImages(invalidAssetPath),
          InvalidPathError
        );
      });

      it('with unsupported type', async () => {
        await assert.rejects(
          codifyImages(assetsPath, { ignoreUnsupportedTypes: false }),
          UnsupportedTypeError
        );
      });
    });

    it('will log', async () => {
      const log = mock.fn();

      verifyImages(await codifyImages(assetsPath, { log }));
      assert.equal(log.mock.callCount(), expectedKeys.length);
    });

    it('handles invalid options', async () => {
      verifyImages(await codifyImages(assetsPath, invalidOptions));
    });

    it('does not modify options', async () => {
      const options = { svgMode: 'uri' };

      verifyImages(await codifyImages(assetsPath, options), 'uri');
      assert.deepEqual(options, { svgMode: 'uri' });
    });

    it('orders images by file name', async () => {
      const images = await codifyImages(assetsPath);

      assert.deepEqual(Object.keys(images), expectedKeys);
    });
  });

  describe('sync', () => {
    describe('generates', () => {
      it('with defaults', () => {
        verifyImages(codifyImagesSync(assetsPath));
      });

      describe('with svg', () => {
        for (const mode of svgModes) {
          it(`mode '${mode}'`, async () => {
            verifyImages(codifyImagesSync(assetsPath, { svgMode: mode }), mode);
          });
        }
      });
    });

    describe('errors', () => {
      it('with invalid svg mode', () => {
        assert.throws(
          () => codifyImagesSync(assetsPath, { svgMode: 'not a mode' }),
          InvalidSvgModeError
        );
      });

      it('with invalid path', () => {
        assert.throws(
          () => codifyImagesSync(invalidAssetPath),
          InvalidPathError
        );
      });

      it('with unsupported type', () => {
        assert.throws(
          () => codifyImagesSync(assetsPath, { ignoreUnsupportedTypes: false }),
          UnsupportedTypeError
        );
      });
    });

    it('will log', () => {
      const log = mock.fn();

      verifyImages(codifyImagesSync(assetsPath, { log }));
      assert.equal(log.mock.callCount(), expectedKeys.length);
    });

    it('handles invalid options', () => {
      verifyImages(codifyImagesSync(assetsPath, invalidOptions));
    });

    it('does not modify options', () => {
      const options = { svgMode: 'uri' };

      verifyImages(codifyImagesSync(assetsPath, options), 'uri');
      assert.deepEqual(options, { svgMode: 'uri' });
    });

    it('orders images by file name', () => {
      const images = codifyImagesSync(assetsPath);

      assert.deepEqual(Object.keys(images), expectedKeys);
    });
  });

  it('exports errors', () => {
    for (const [name, error] of Object.entries(errors)) {
      assert.equal(codify[name], error);
    }
  });
});
