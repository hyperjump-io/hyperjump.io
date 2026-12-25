// An Expressive Code plugin that underlines a type error in a code block, like
// an editor does. The block's fence gives the error's position and message,
// the way the linter prints them:
// ```typescript error="9:29-9:38 Type 'string' is not assignable to type 'number'."```.
// Lines and columns are from 1, and the end is after the last character. The
// message is the underline's title.
import { annotate } from "./class-annotation.js";

export default function pluginTypeErrors() {
  return {
    name: "type-errors",
    hooks: {
      postprocessAnalyzedCode: ({ codeBlock }) => {
        const error = codeBlock.metaOptions.getString("error");
        if (error !== undefined) {
          underlineError(codeBlock, error);
        }
      }
    }
  };
}

function underlineError(codeBlock, error) {
  const { position, message } = parseError(error) ?? {};
  if (!position || !isInCode(position, codeBlock.getLines())) {
    const page = codeBlock.parentDocument?.sourceFilePath;
    throw Error(`'error="${error}"' isn't a position in its code block and a message, in '${page}'`);
  }
  annotate(codeBlock, position, "type-error", "latest", { title: message });
}

function parseError(text) {
  const match = /^(\d+):(\d+)-(\d+):(\d+)\s+(\S.*)$/.exec(text);
  if (!match) return undefined;
  const [startLine, startColumn, endLine, endColumn] = match.slice(1, 5).map(Number);
  return {
    position: {
      start: { line: startLine, column: startColumn },
      end: { line: endLine, column: endColumn }
    },
    message: match[5]
  };
}

// Whether a position isn't empty, and starts and ends on a character that
// isn't a space
function isInCode({ start, end }, lines) {
  const first = lines[start.line - 1]?.text[start.column - 1];
  const last = lines[end.line - 1]?.text[end.column - 2];
  const isForward = start.line < end.line || (start.line === end.line && start.column < end.column);
  return isForward && /\S/.test(first ?? "") && /\S/.test(last ?? "");
}
