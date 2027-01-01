import * as errors from './errors.js';
import { basename, extname, join, resolve as resolvePath } from 'node:path';
import { readdirSync, readFileSync } from 'node:fs';
import camelCase from 'lodash/camelCase.js';
import { optimize } from 'svgo';
import svgToMiniDataURI from 'mini-svg-data-uri';

export * from './errors.js';

const {
  DuplicateNameError,
  InvalidOptimizeSvgError,
  InvalidPathError,
  InvalidSvgModeError,
  SvgOptimizationError,
  UnsupportedTypeError
} = errors;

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
const identifierRegex = /^[$_\p{ID_Start}][$\u200C\u200D\p{ID_Continue}]*$/u;
const reservedWords = new Set([
  'arguments await break case catch class const continue debugger default',
  'delete do else enum eval export extends false finally for function if',
  'implements import in instanceof interface let new null package private',
  'protected public return static super switch this throw true try typeof',
  'var void while with yield'
].join(' ').split(' '));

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

const eofMarker = 'codify-images-eof';
const validateSvgPlugin = {
  name: 'validate-svg',
  fn: root => {
    const last = root.children.at(-1);
    const hasEof = last?.type === 'comment' && last.value === eofMarker;
    const hasSvg = root.children.some(
      node => node.type === 'element' && node.name === 'svg'
    );

    if (!hasEof || !hasSvg) {
      throw new Error('Invalid SVG document');
    }
  }
};

const optimizeSvg = (path, source, options) => {
  const config = isObject(options.optimizeSvg) ?
    { ...options.optimizeSvg, path } :
    { path };

  try {
    optimize(`${source}<!--${eofMarker}-->`, {
      path,
      plugins: [validateSvgPlugin]
    });

    return optimize(source, config).data;
  } catch (err) {
    throw new SvgOptimizationError(path, err);
  }
};

const readImageSource = (path, format, isSvg, options) => {
  if (!isSvg || !options.optimizeSvg) {
    return readFileSync(path, format);
  }

  const optimized = optimizeSvg(path, readFileSync(path, 'utf-8'), options);

  return format === 'base64' ?
    Buffer.from(optimized, 'utf-8').toString('base64') :
    optimized;
};

const getImageDataUri = (path, mime, isSvg, options) => {
  const encoding = getEncoding(isSvg, options);
  const format = getFormat(encoding);
  const source = sanitizeFileData(
    readImageSource(path, format, isSvg, options)
  );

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

const isValidName = name => {
  return typeof name === 'string' &&
    identifierRegex.test(name) &&
    !reservedWords.has(name) &&
    name !== '__proto__';
};

const resolveName = (image, paths, options) => {
  if (!paths.has(image.name)) {
    return image.name;
  }

  const existingPath = paths.get(image.name);

  if (typeof options.resolveDuplicateName !== 'function') {
    throw new DuplicateNameError(image.name, image.path, existingPath);
  }

  const name = options.resolveDuplicateName(
    image.path,
    image.name,
    existingPath
  );

  if (!isValidName(name) || paths.has(name)) {
    const replacement = typeof name === 'string' ?
      `'${name}'` :
      `of type ${typeof name}`;
    const reason =
      `replacement ${replacement} is not a valid, unused identifier`;

    throw new DuplicateNameError(
      image.name,
      image.path,
      existingPath,
      reason
    );
  }

  return name;
};

const processFiles = (path, entries, options) => {
  const images = {};
  const paths = new Map();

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
    const name = resolveName(image, paths, options);

    images[name] = image.data;

    paths.set(name, image.path);
    options.log?.(image.path, name);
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

  if (!Object.hasOwn(sanitized, 'optimizeSvg') ||
    sanitized.optimizeSvg === undefined) {
    sanitized.optimizeSvg = false;
  } else if (isObject(sanitized.optimizeSvg)) {
    if (sanitized.optimizeSvg.datauri !== undefined) {
      throw new InvalidOptimizeSvgError('datauri', 'use svgMode instead');
    }

    sanitized.optimizeSvg = { ...sanitized.optimizeSvg };
  } else if (typeof sanitized.optimizeSvg !== 'boolean') {
    throw new InvalidOptimizeSvgError(sanitized.optimizeSvg);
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
