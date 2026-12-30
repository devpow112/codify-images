import * as errors from './errors.js';
import { basename, extname, join, resolve as resolvePath } from 'node:path';
import { readdirSync, readFileSync } from 'node:fs';
import camelCase from 'lodash/camelCase.js';
import svgToMiniDataURI from 'mini-svg-data-uri';

const { InvalidPathError, InvalidSvgModeError, UnsupportedTypeError } = errors;

const svgExtension = '.svg';
const supportedMimeTypes = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml'
};
const svgModes = ['base64', 'uri', 'mini', 'mini-srcset'];

const isObject = value => {
  return Object.prototype.toString.call(value) === '[object Object]';
};

const getEncoding = (isSvg, options) => {
  if (isSvg) {
    return options.svgMode;
  }

  return 'base64';
};

const getFormat = encoding => {
  switch (encoding) {
    case 'mini':
    case 'mini-srcset':
    case 'uri':
      return 'utf-8';
    default:
      return 'base64';
  }
};

const sanitizeFileData = data => {
  return data.replace(/[\r\n]+/gm, '');
};

const buildDataUri = (source, mime, encoding) => {
  if (encoding === 'uri') {
    return `data:${mime},${encodeURIComponent(source)}`;
  } else if (encoding === 'mini') {
    return svgToMiniDataURI(source);
  } else if (encoding === 'mini-srcset') {
    return svgToMiniDataURI.toSrcset(source);
  }

  return `data:${mime};${encoding},${source}`;
};

const isSupported = extension => {
  return supportedMimeTypes[extension] !== undefined;
};

const getImageDataUri = (path, mime, isSvg, options) => {
  const encoding = getEncoding(isSvg, options);
  const format = getFormat(encoding);
  const source = sanitizeFileData(readFileSync(path, format));

  return buildDataUri(source, mime, encoding);
};

const processFile = (path, extension, options) => {
  const mime = supportedMimeTypes[extension];
  const isSvg = mime === supportedMimeTypes[svgExtension];

  return {
    path,
    name: camelCase(basename(path)),
    data: getImageDataUri(path, mime, isSvg, options)
  };
};

const processFiles = (path, entries, options) => {
  const images = {};

  for (const entry of entries) {
    if (entry.isDirectory()) {
      continue;
    }

    const filePath = join(path, entry.name);
    const extension = extname(filePath);

    if (!isSupported(extension)) {
      if (options.ignoreUnsupportedTypes === true) {
        continue;
      } else {
        throw new UnsupportedTypeError(extension);
      }
    }

    const image = processFile(filePath, extension, options);

    images[image.name] = image.data;

    options.log?.(image.path, image.name);
  }

  return images;
};

const sanitizeOptions = options => {
  const sanitized = isObject(options) ? { ...options } : {};

  if (!Object.hasOwn(sanitized, 'ignoreUnsupportedTypes')) {
    sanitized.ignoreUnsupportedTypes = true;
  } else {
    sanitized.ignoreUnsupportedTypes =
      sanitized.ignoreUnsupportedTypes === true;
  }

  if (!Object.hasOwn(sanitized, 'svgMode')) {
    sanitized.svgMode = 'base64';
  } else if (!svgModes.includes(sanitized.svgMode)) {
    throw new InvalidSvgModeError(sanitized.svgMode);
  }

  return sanitized;
};

export const codifyImagesSync = (path, options = {}) => {
  let entries;

  try {
    entries = readdirSync(resolvePath(path), { withFileTypes: true })
      .sort((a, b) => (a.name > b.name) - (a.name < b.name));
  } catch {
    throw new InvalidPathError(path);
  }

  return processFiles(path, entries, sanitizeOptions(options));
};

export const codifyImages = (path, options = {}) => {
  return new Promise((resolve, reject) => {
    try {
      resolve(codifyImagesSync(path, sanitizeOptions(options)));
    } catch (err) {
      reject(err);
    }
  });
};

export default {
  codifyImages,
  codifyImagesSync
};
