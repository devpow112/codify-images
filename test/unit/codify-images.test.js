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

const {
  InvalidOptimizeSvgError,
  InvalidPathError,
  InvalidSvgModeError,
  UnsupportedTypeError
} = errors;
const invalidAssetPath = 'not a path';
const invalidOptions = 'not options';
const invalidOptimizeSvgValues = [
  'not valid',
  123,
  null,
  [],
  { datauri: 'base64' }
];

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

          it(`mode '${mode}' optimized`, async () => {
            const images = await codifyImages(
              assetsPath,
              { optimizeSvg: true, svgMode: mode }
            );

            verifyImages(images, mode, { optimized: true });
          });
        }

        it('treats undefined optimizeSvg as false', async () => {
          const images = await codifyImages(
            assetsPath,
            { optimizeSvg: undefined }
          );

          verifyImages(images);
        });
      });
    });

    describe('errors', () => {
      it('with invalid svg mode', async () => {
        await assert.rejects(
          codifyImages(assetsPath, { svgMode: 'not a mode' }),
          InvalidSvgModeError
        );
      });

      for (const value of invalidOptimizeSvgValues) {
        it(`with invalid optimizeSvg (${JSON.stringify(value)})`, async () => {
          await assert.rejects(
            codifyImages(assetsPath, { optimizeSvg: value }),
            InvalidOptimizeSvgError
          );
        });
      }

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
      const optimizeSvg = { datauri: undefined, multipass: true };
      const options = { optimizeSvg, svgMode: 'uri' };
      const images = await codifyImages(assetsPath, options);

      verifyImages(images, 'uri', { optimized: true });
      assert.deepEqual(
        options,
        { optimizeSvg: { datauri: undefined, multipass: true }, svgMode: 'uri' }
      );
      assert.deepEqual(optimizeSvg, { datauri: undefined, multipass: true });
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
          it(`mode '${mode}'`, () => {
            verifyImages(codifyImagesSync(assetsPath, { svgMode: mode }), mode);
          });

          it(`mode '${mode}' optimized`, () => {
            const images = codifyImagesSync(
              assetsPath,
              { optimizeSvg: true, svgMode: mode }
            );

            verifyImages(images, mode, { optimized: true });
          });
        }

        it('treats undefined optimizeSvg as false', () => {
          const images = codifyImagesSync(
            assetsPath,
            { optimizeSvg: undefined }
          );

          verifyImages(images);
        });
      });
    });

    describe('errors', () => {
      it('with invalid svg mode', () => {
        assert.throws(
          () => codifyImagesSync(assetsPath, { svgMode: 'not a mode' }),
          InvalidSvgModeError
        );
      });

      for (const value of invalidOptimizeSvgValues) {
        it(`with invalid optimizeSvg (${JSON.stringify(value)})`, () => {
          assert.throws(
            () => codifyImagesSync(assetsPath, { optimizeSvg: value }),
            InvalidOptimizeSvgError
          );
        });
      }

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
      const optimizeSvg = { multipass: true };
      const options = { optimizeSvg, svgMode: 'uri' };
      const images = codifyImagesSync(assetsPath, options);

      verifyImages(images, 'uri', { optimized: true });
      assert.deepEqual(
        options,
        { optimizeSvg: { multipass: true }, svgMode: 'uri' }
      );
      assert.deepEqual(optimizeSvg, { multipass: true });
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
