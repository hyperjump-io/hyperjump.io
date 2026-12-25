// An Expressive Code annotation that wraps the code it covers in a span with
// a class, for the site's CSS. It renders after syntax highlighting, so it
// wraps the highlighted tokens, and one that renders later wraps the others.
import { ExpressiveCodeAnnotation } from "@expressive-code/core";
import { h } from "@expressive-code/core/hast";

export class ClassAnnotation extends ExpressiveCodeAnnotation {
  constructor(className, renderPhase, properties, inlineRange) {
    super({ inlineRange, renderPhase });
    this.className = className;
    this.properties = properties;
  }

  render({ nodesToTransform }) {
    return nodesToTransform.map((node) => h("span", { ...this.properties, class: this.className }, node));
  }
}

// Annotates a position in a code block, with lines and columns from 1. It can
// span lines, so each line it's on gets its own annotation, without the
// line's indentation.
export function annotate(codeBlock, { start, end }, className, renderPhase = "earlier", properties = {}) {
  for (let line = start.line; line <= end.line; line++) {
    const code = codeBlock.getLine(line - 1);
    const indentation = code.text.length - code.text.trimStart().length;
    code.addAnnotation(new ClassAnnotation(className, renderPhase, properties, {
      columnStart: line === start.line ? start.column - 1 : indentation,
      columnEnd: line === end.line ? end.column - 1 : code.text.length
    }));
  }
}
