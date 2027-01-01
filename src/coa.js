import { InvalidArgumentError, Option } from 'commander';
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { codifyImagesSync } from './codify-images.js';
import packageJson from '../package.json' with { type: 'json' };
import { resolve } from 'node:path';
import { styleText } from 'node:util';

const { name: cliName, version: cliVersion } = packageJson;

const isBlockComment = comment => {
  return comment.length >= 4 &&
    comment.startsWith('/*') &&
    comment.endsWith('*/') &&
    !comment.slice(2, -2).includes('*/');
};

const formatBanner = banner => {
  if (!banner) {
    return '';
  }

  const trimmed = banner.trim();

  if (isBlockComment(trimmed)) {
    return `${trimmed}\n`;
  }

  const lines = trimmed
    .split(/\r\n|[\n\r\u2028\u2029]/)
    .map(line => (line.trimStart().startsWith('//') ? line : `// ${line}`));

  return `${lines.join('\n')}\n`;
};

const generateStart = options => {
  let output = formatBanner(options.banner);

  if (options.es === 5) {
    output += 'module.exports = {\n';
  }

  return output;
};

const generateLine = (name, data, options) => {
  const adjustedData = options.doubleQuotes !== true ?
    `'${data.replaceAll('\'', '\\\'')}'` :
    `"${data}"`;
  const indentType = options.indentType === 'tab' ? '\t' : ' ';
  const indent = indentType.repeat(options.indentCount);

  return options.es === 6 ?
    `export const ${name} = ${adjustedData};` :
    `${indent}${name}: ${adjustedData}`;
};

const generateLineEnding = (options, last) => {
  return options.es !== 6 && !last ? ',\n' : '\n';
};

const generateEnd = options => {
  return options.es !== 6 ? '};\n' : '';
};

const writeOutput = (outputPath, output, options) => {
  mkdirSync(options.output, { recursive: true });
  writeFileSync(outputPath, output, { encoding: 'utf-8' });
};

const logStart = message => {
  console.log(styleText('yellow', message));
  console.group();
};

const logInfo = message => {
  console.log(styleText('blue', message));
};

const logError = message => {
  console.groupEnd();
  console.log(styleText('red', `error: ${message}`));
};

const logProcessed = (path, name) => {
  logInfo(`processed image (${path} => ${name})`);
};

const logEnd = message => {
  console.groupEnd();
  console.log(styleText('green', message));
};

const generate = options => {
  logStart(`generating exports (${options.input}) ...`);

  let output = generateStart(options);
  const images = codifyImagesSync(
    options.input,
    {
      log: logProcessed,
      optimizeSvg: options.optimizeSvg,
      svgMode: options.svgMode
    }
  );

  const keys = Object.keys(images);

  if (keys.length === 0) {
    throw new Error('no images available at input path.');
  }

  for (const [index, key] of keys.entries()) {
    const data = images[key];

    output += generateLine(key, data, options);
    output += generateLineEnding(options, index === keys.length - 1);

    logInfo(`writing export (${key})`);
  }

  output += generateEnd(options);

  const outputPath = resolve(options.output, `images.${options.extension}`);

  writeOutput(outputPath, output, options);
  logEnd(`exports generated (${outputPath})`);
};

const customParseInt = value => {
  const parsedValue = Number.parseInt(value, 10);

  if (Number.isNaN(parsedValue)) {
    throw new InvalidArgumentError('Must be valid integer.');
  } else if (parsedValue <= 0) {
    throw new InvalidArgumentError('Must be positive integer.');
  }

  return parsedValue;
};

export const setUpProgram = program => {
  program
    .name(cliName)
    .version(cliVersion)
    .showHelpAfterError()
    .configureOutput({
      outputError: (message, write) => write(
        styleText('red', message, { stream: process.stderr })
      )
    })
    .argument(
      '<input path>',
      'path to where image files reside',
      value => {
        const path = resolve(value);
        let stat;

        try {
          stat = statSync(path);
        } catch {
          throw new InvalidArgumentError('Must exist.');
        }

        if (!stat.isDirectory()) {
          throw new InvalidArgumentError('Must be directory.');
        }

        return path;
      }
    )
    .option(
      '-d, --double-quotes',
      'Use double quotes for output instead of single quotes',
      false
    )
    .option(
      '-o, --output <path>',
      'path to write generated files',
      value => resolve(value),
      'generated'
    )
    .option(
      '-e, --es <version>',
      'version of ESM to generate',
      value => {
        const parsedValue = customParseInt(value);
        const choicesEs = [5, 6];

        if (!choicesEs.includes(parsedValue)) {
          const choices = choicesEs.join(', ');

          throw new InvalidArgumentError(`Allowed choices are ${choices}.`);
        }

        return parsedValue;
      },
      6
    )
    .addOption(
      new Option('--extension <extension>', 'output file extension')
        .choices(['js', 'cjs', 'mjs'])
        .default('js')
    )
    .option(
      '-c, --indent-count <count>',
      'number of indent elements to output',
      value => customParseInt(value),
      1
    )
    .option(
      '-b, --banner <comment>',
      'banner comment to include at top of generated file',
      value => {
        if (value.trim().length === 0) {
          throw new InvalidArgumentError('Must not be empty.');
        }

        return value;
      },
      'auto-generated'
    )
    .option(
      '-B, --no-banner',
      'do not include banner comment at top of generated file'
    )
    .addOption(
      new Option('-t, --indent-type <type>', 'type of indent to output')
        .choices(['tab', 'space'])
        .default('tab')
    )
    .addOption(
      new Option('-s, --svg-mode <mode>', 'output mode to use for SVG images')
        .choices(['base64', 'uri', 'mini', 'mini-srcset'])
        .default('base64')
    )
    .option(
      '--optimize-svg',
      'optimize SVG images with SVGO',
      false
    )
    .action((input, opts) => {
      if (opts.output === 'generated') {
        opts.output = resolve(opts.output);
      }

      try {
        if (opts.extension !== 'js' &&
          opts.extension !== (opts.es === 5 ? 'cjs' : 'mjs')) {
          throw new InvalidArgumentError(
            'Output extension must match the ES version.'
          );
        }

        generate({ input, ...opts });
      } catch (err) {
        logError(err.message);

        throw err;
      }
    });
};
