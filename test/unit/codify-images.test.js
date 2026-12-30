import * as errors from '../../src/errors.js';
import * as expectedImages from '../assets/images.js';
import { codifyImages, codifyImagesSync } from '../../src/codify-images.js';
import assert from 'node:assert/strict';
import { join } from 'path';
import { mock } from 'node:test';

const { InvalidPathError, InvalidSvgModeError, UnsupportedTypeError } = errors;
const assetsPath = join(__dirname, '../assets/');
const svgModes = ['base64', 'uri', 'mini', 'mini-srcset'];
const excludeKeys = [
  'testSvgBase64',
  'testSvgUri',
  'testSvgMini',
  'testSvgMiniSrcset'
];
const expectedKeys = [...Object.keys(expectedImages), 'testSvg'].filter(
  e => !excludeKeys.includes(e)
).sort();
const invalidAssetPath = 'not a path';
const invalidOptions = 'not options';

const verifyImages = (images, svgMode) => {
  assert.ok(images instanceof Object);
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

describe('codify-images', function() {
  this.timeout(100);
  this.slow(50);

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
  });
});
