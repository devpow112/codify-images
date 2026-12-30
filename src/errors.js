class CodifyError extends Error {
  constructor(message, code, exitCode = 1) {
    super(message);

    this.name = this.constructor.name;
    this.code = `codifyImages.${code}`;
    this.exitCode = exitCode;
  }
}

export class UnsupportedTypeError extends CodifyError {
  constructor(extension) {
    super(
      `Type '${extension}' is not a supported image format`,
      'unsupportedTypeError'
    );
  }
}

export class InvalidPathError extends CodifyError {
  constructor(path) {
    super(`Path '${path}' is not a valid path`, 'invalidPathError');
  }
}

export class InvalidSvgModeError extends CodifyError {
  constructor(mode) {
    super(`SVG mode '${mode}' is not a valid mode`, 'invalidSvgModeError');
  }
}
