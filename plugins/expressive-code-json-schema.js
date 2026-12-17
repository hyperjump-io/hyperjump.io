// An Expressive Code plugin that highlights the keywords of a JSON Schema in
// a `json` code block, so they look different from property names that
// aren't keywords. A block is a schema if it has `$schema`, or if its fence
// gives the dialect it's loaded with, for a schema without `$schema`:
// ```json dialect=https://json-schema.org/draft/2020-12/schema```. It's resolved
// with @hyperjump/json-schema, so a keyword is whatever the schema's dialect
// says it is, wherever it is in the schema. Each property gets classes:
//
// - `json-schema-dialect` on the name of `$schema`, and
//   `json-schema-dialect-uri` on its value
// - `json-schema-identifier` on the name of a keyword that identifies a
//   schema (`$id`, `$anchor`, `$dynamicAnchor`, ...), and
//   `json-schema-identifier-value` on its value
// - `json-schema-comment` on all of `$comment`
// - `json-schema-reference-value` on the value of a keyword that references
//   a schema (`$ref`, `$dynamicRef`, `$recursiveRef`), and
//   `json-schema-reference-object` on all of the object a `$ref` replaces
//   (draft-04 through draft-07), since the whole object is the reference
// - `json-schema-keyword` on the name of any other keyword, including a `$ref`
//   that replaces the schema it's in
// - `json-schema-ignored` on all of a property of a schema that has no
//   effect: one that isn't a keyword in its dialect, or a sibling of a `$ref`
//   that replaces the schema
// - `json-schema-extension` on the name of an `x-` keyword in v1, where it's
//   an annotation, not an unknown keyword
// - `json-schema-property` on the name of any other property, like a name in
//   `properties`
//
// A `javascript`, `js`, `typescript`, or `ts` block is highlighted too, in
// each object literal with `$schema` (see javascript-schemas.js).
//
// A `jref` block is parsed as JRef with @hyperjump/browser, and each
// reference looks like a `$ref` that replaces its schema: `$ref`'s name gets
// `json-schema-core` and `json-schema-keyword`, the object gets
// `json-schema-reference-object`, and its other properties get
// `json-schema-ignored`, since a reference is replaced by what it refers to.
//
// The name of a core keyword (`$schema`, `$id`, `$ref`, `$defs`, ... the core
// vocabulary of 2019-09 and 2020-12, and the same keywords in other dialects)
// also gets `json-schema-core`.
//
// On a lint rule's page, the block is linted with that rule, and what each
// message is about gets `json-schema-lint-warn` or `json-schema-lint-error`,
// by the rule's severity in `recommended`, which the page says, with the
// message as its title. If the messages aren't the ones the page lists after
// the block, it's an error, so the page and the rule don't drift apart.
//
// An instance rule's example is two blocks: ```json schema```, a schema that
// isn't linted, and after it ```json instance```, which is linted as an
// instance of it: validated, annotated with what's evaluated and the formats
// it isn't in, and then linted. An instance isn't a
// schema, so its properties aren't highlighted.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { PluginStyleSettings } from "@expressive-code/core";
import { ClassAnnotation } from "./class-annotation.js";
import { javascriptSchemas } from "./javascript-schemas.js";
import { sources, repoDir, hasDocs } from "../sources.js";

const unknownKeyword = "https://json-schema.org/keyword/unknown#";
const dialectKeyword = "https://json-schema.org/keyword/schema";
const commentKeyword = "https://json-schema.org/keyword/comment";
const v1Dialect = "https://json-schema.org/v1";
const coreKeyword = /^https:\/\/json-schema\.org\/keyword\/(?:draft-[^/]+\/)?(?:schema|vocabulary|id|anchor|dynamicAnchor|recursiveAnchor|ref|dynamicRef|recursiveRef|definitions|comment)$/;
const referenceKeyword = /^https:\/\/json-schema\.org\/keyword\/(?:draft-[^/]+\/)?(?:ref|dynamicRef|recursiveRef)$/;
const identifierKeyword = /^https:\/\/json-schema\.org\/keyword\/(?:draft-[^/]+\/)?(?:id|anchor|dynamicAnchor|recursiveAnchor)$/;

export default function pluginJsonSchema() {
  return {
    name: "json-schema",
    // A color from each code theme, so any theme works: its color for
    // comments, for what's styled like one. CSS gets it as
    // `--ec-jsonSchema-comment`.
    styleSettings: new PluginStyleSettings({
      defaultValues: {
        jsonSchema: {
          comment: ({ theme }) => tokenColor(theme, "comment")
        }
      }
    }),
    hooks: {
      postprocessAnalyzedCode: async ({ codeBlock }) => {
        if (codeBlock.language === "json") {
          await highlightJson(codeBlock);
        } else if (codeBlock.language === "jref") {
          await highlightJref(codeBlock);
        } else if (["javascript", "js"].includes(codeBlock.language) && codeBlock.code.includes("$schema")) {
          await highlightJavaScript(codeBlock);
        } else if (["typescript", "ts"].includes(codeBlock.language) && codeBlock.code.includes("$schema")) {
          await highlightJavaScript(codeBlock, { typescript: true });
        }
      }
    }
  };
}

async function highlightJson(codeBlock) {
  const page = codeBlock.parentDocument?.sourceFilePath;
  const kind = blockKind(codeBlock);
  if (kind === "instance") {
    const rule = page && lintRule(page);
    if (rule) {
      await lintInstance(codeBlock, page, rule);
    }
    return;
  }

  const dialectUri = codeBlock.metaOptions.getString("dialect");
  if (!dialectUri && !codeBlock.code.includes("\"$schema\"")) {
    return;
  }
  // An instance's schema isn't linted
  const rule = kind === "schema" ? undefined : page && lintRule(page);
  const resolved = await resolve(codeBlock.code, dialectUri, rule);
  if (!resolved) {
    return;
  }
  highlight(codeBlock, resolved.tree, (position) => position);
  if (rule) {
    underlineLintMessages(codeBlock, page, rule, resolved.messages);
  }
}

// A JRef reference is styled like a `$ref` that replaces its schema.
async function highlightJref(codeBlock) {
  const lib = await library();
  if (!lib) return;
  // Every document has a URL, and nothing here resolves against it
  const { node } = lib.fromJref(codeBlock.code, "https://example.com/example.jref");
  for (const reference of node ? referenceObjects(node) : []) {
    for (const property of reference.children) {
      const [name] = property.children;
      if (name.value === "$ref") {
        annotate(codeBlock, name.position, "json-schema-core");
        annotate(codeBlock, name.position, "json-schema-keyword");
      } else {
        annotate(codeBlock, property.position, "json-schema-ignored");
      }
    }
    annotate(codeBlock, reference.position, "json-schema-reference-object", "later");
  }
}

// Each schema is resolved as JSON, and what's marked in the JSON is marked
// where it came from in the code.
async function highlightJavaScript(codeBlock, options) {
  const { code } = codeBlock;
  for (const { json, sourceRange } of javascriptSchemas(code, options)) {
    const resolved = await resolve(json);
    if (!resolved) {
      continue;
    }
    highlight(codeBlock, resolved.tree, (position) => {
      const range = sourceRange(position.start.offset, position.end.offset);
      return range && { start: point(code, range[0]), end: point(code, range[1]) };
    });
  }
}

// Marks a schema AST's nodes in a code block, where `toBlock` says they are
function highlight(codeBlock, schema, toBlock) {
  for (const [node, className] of marks(schema)) {
    const position = toBlock(node.position);
    if (position) {
      annotate(codeBlock, position, className);
    }
  }
  for (const reference of referenceObjects(schema)) {
    const position = toBlock(reference.position);
    if (position) {
      // It wraps everything else in the object, so it renders last.
      annotate(codeBlock, position, "json-schema-reference-object", "later");
    }
  }
}

// The line and column (both from 1) of an offset in code
function point(code, offset) {
  const before = code.slice(0, offset);
  const line = before.split("\n").length;
  return { line, column: offset - before.lastIndexOf("\n") };
}

// A theme's color for a scope, like `string`: its last rule for it, since
// later rules win
function tokenColor(theme, scope) {
  const rule = theme.settings.findLast((setting) => [].concat(setting.scope ?? []).includes(scope));
  return rule?.settings?.foreground ?? theme.colors["editor.foreground"];
}

// The rule a page is about, from its path: `json-schema/linting/rules/<rule>.md`
function lintRule(page) {
  return /\/json-schema\/linting\/rules\/(?!index\.md$)([^/]+)\.md$/.exec(page)?.[1];
}

// `schema` or `instance` from a block's fence, like ```json instance```
function blockKind(codeBlock) {
  const words = codeBlock.meta.split(/\s+/);
  return words.includes("instance") ? "instance" : words.includes("schema") ? "schema" : undefined;
}

// Lints an instance block with a rule, against the schema block before it
// in its example, and underlines what each message is about
async function lintInstance(codeBlock, page, rule) {
  const block = pageBlock(page, codeBlock);
  const schema = block.schema;
  if (schema === undefined) {
    throw Error(`An instance example of '${rule}' has no \`json schema\` block before it`);
  }
  const lib = await library();
  if (!lib) return;
  const { config, compile, jsonSchemaValidate, rejsonParse, unified, VFile, lintRules } = lib;
  const compiled = await compile(config, JSON.parse(schema));
  const processor = unified()
    .use(rejsonParse, { url: "https://example.com/instance.json" })
    .use(jsonSchemaValidate, { compiled, evaluated: true, formats: true })
    .use(await lintRules(rule));
  const file = new VFile(codeBlock.code);
  await processor.run(processor.parse(file), file);
  underlineLintMessages(codeBlock, page, rule, file.messages.filter((message) => message.ruleId === rule));
}

// Underlines what each of the rule's messages is about, and throws if they
// aren't the messages the page lists after the block.
function underlineLintMessages(codeBlock, page, rule, messages) {
  const severity = pageSeverity(page);
  for (const message of messages) {
    const position = message.place?.start ? message.place : undefined;
    if (position) {
      annotate(codeBlock, position, `json-schema-lint-${severity}`, "latest", { title: message.reason });
    }
  }

  const actual = messages.map((message) => message.reason).sort();
  const expected = [...pageBlock(page, codeBlock).messages].sort();
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw Error(`'${rule}' doesn't report what its page says for an example.
  The page: ${JSON.stringify(expected)}
  The rule: ${JSON.stringify(actual)}`);
  }
}

const pageSources = new Map();
function pageSource(page) {
  if (!pageSources.has(page)) {
    pageSources.set(page, readFileSync(page, "utf8"));
  }
  return pageSources.get(page);
}

// A rule page says "In `recommended`, as a warning" (or "an error").
function pageSeverity(page) {
  return /In `recommended`, as an error/.test(pageSource(page)) ? "error" : "warn";
}

// A code block's fence on its page: its code, the messages the page lists
// in the blockquote after it, one per line, and for an instance, the code
// of the `json schema` block before it under the same heading. Expressive
// Code numbers a page's code blocks in order (`groupIndex`), so two blocks
// with the same code are told apart.
function pageBlock(page, codeBlock) {
  const index = codeBlock.parentDocument?.positionInDocument?.groupIndex;
  const block = index === undefined ? undefined : pageBlocks(page)[index];
  if (block?.code !== codeBlock.code) {
    throw Error(`Code block ${index} of '${page}' isn't the one rendered`);
  }
  return block;
}

const pageBlockLists = new Map();
function pageBlocks(page) {
  if (!pageBlockLists.has(page)) {
    const lines = pageSource(page).split("\n");
    const blocks = [];
    let schema;
    for (let index = 0; index < lines.length; index++) {
      const line = lines[index];
      if (line.startsWith("#")) {
        schema = undefined;
      }
      const fence = /^(`{3,})(.*)$/.exec(line);
      if (!fence) {
        continue;
      }
      const code = [];
      for (index++; index < lines.length && lines[index] !== fence[1]; index++) {
        code.push(lines[index]);
      }
      let next = index + 1;
      while (lines[next] === "") {
        next++;
      }
      const messages = [];
      for (; lines[next]?.startsWith(">"); next++) {
        if (lines[next].startsWith("> ")) {
          messages.push(lines[next].slice(2));
        }
      }
      const words = fence[2].trim().split(/\s+/);
      blocks.push({ code: code.join("\n"), messages, schema: words.includes("instance") ? schema : undefined });
      if (words[0] === "json" && words.includes("schema")) {
        schema = code.join("\n");
      }
    }
    pageBlockLists.set(page, blocks);
  }
  return pageBlockLists.get(page);
}

// A node can span lines, so each line it's on gets its own annotation,
// without the line's indentation.
function annotate(codeBlock, { start, end }, className, renderPhase = "earlier", properties = {}) {
  for (let line = start.line; line <= end.line; line++) {
    const code = codeBlock.getLine(line - 1);
    const indentation = code.text.length - code.text.trimStart().length;
    code.addAnnotation(new ClassAnnotation(className, renderPhase, properties, {
      columnStart: line === start.line ? start.column - 1 : indentation,
      columnEnd: line === end.line ? end.column - 1 : code.text.length
    }));
  }
}

// The schema AST of a code block, and the messages of a lint rule, if one is
// given, or undefined if it can't be resolved. A dialect, if one is given, is
// the one the schema is loaded with, for a schema without `$schema`. It can't
// retrieve anything, so a `$schema` that isn't a built-in dialect has no
// keywords.
async function resolve(code, dialectUri, rule) {
  const lib = await library();
  if (!lib) return undefined;
  const { config, Hyperjump, jsonSchemaResolve, rejsonParse, unified, VFile, lintRules } = lib;
  const processor = unified()
    // A block has no path, so the parser gives its document this URL. Each
    // block has a session of its own, so they can share it. It's in some
    // lint messages.
    .use(rejsonParse, { accept: "recovered", url: "https://example.com/schema.json" })
    .use(jsonSchemaResolve, {
      session: new Hyperjump(config),
      ...dialectUri && { dialectUri }
    });
  if (rule) {
    processor.use(await lintRules(rule));
  }
  const file = new VFile(code);
  try {
    const tree = await processor.run(processor.parse(file), file);
    return { tree, messages: file.messages.filter((message) => message.ruleId === rule) };
  } catch {
    return undefined;
  }
}

// Each node to mark, with its class
function* marks(node, parent) {
  if (node.type === "json-property") {
    yield* propertyMarks(node, parent);
  }
  for (const child of node.children ?? []) {
    yield* marks(child, node);
  }
}

// The objects a `$ref` replaces (draft-04 through draft-07), or JRef's
// references
function* referenceObjects(node) {
  if (node.type === "reference") {
    yield node;
  }
  for (const child of node.children ?? []) {
    yield* referenceObjects(child);
  }
}

function* propertyMarks(property, object) {
  const [name, value] = property.children;
  const keywordUri = property.keywordUri ?? "";
  if (coreKeyword.test(keywordUri)) {
    yield [name, "json-schema-core"];
  }
  if (keywordUri === dialectKeyword) {
    yield [name, "json-schema-dialect"];
    yield [value, "json-schema-dialect-uri"];
  } else if (keywordUri === commentKeyword) {
    yield [property, "json-schema-comment"];
  } else if (identifierKeyword.test(keywordUri)) {
    yield [name, "json-schema-identifier"];
    yield [value, "json-schema-identifier-value"];
  } else if (keywordUri.startsWith(unknownKeyword)) {
    if (object.dialectUri === v1Dialect && name.value.startsWith("x-")) {
      yield [name, "json-schema-extension"];
    } else {
      yield [property, "json-schema-ignored"];
    }
  } else if (referenceKeyword.test(keywordUri)) {
    yield [name, "json-schema-keyword"];
    yield [value, "json-schema-reference-value"];
  } else if (keywordUri) {
    yield [name, "json-schema-keyword"];
  } else if (object.type === "reference" && name.value === "$ref") {
    yield [name, "json-schema-core"];
    yield [name, "json-schema-keyword"];
  } else if (object.type === "reference") {
    yield [property, "json-schema-ignored"];
  } else {
    yield [name, "json-schema-property"];
  }
}

// @hyperjump/json-schema v2 isn't published, so it's loaded from the repo the
// site is built from, with every dialect. unified and browser's JSON and JRef
// parsers are found where json-schema finds them, so they're the copies it
// uses: browser is the site's own dependency, for json-schema's peer
// dependency, unless a local checkout has its own. Until json-schema
// has docs, its branch is v1, which isn't loaded, and examples aren't
// highlighted.
let loading;
function library() {
  loading ??= (async () => {
    const source = sources.find(({ repo }) => repo === "json-schema");
    if (!hasDocs(source)) return undefined;
    const dir = repoDir(source);
    const { jsonSchemaConfig, jsonSchemaResolve, compile, jsonSchemaValidate } = await importExport(dir, ".");
    const dialects = {
      "./v1": "v1Dialect",
      "./draft-04": "draft04Dialect",
      "./draft-06": "draft06Dialect",
      "./draft-07": "draft07Dialect",
      "./draft-2019-09": "draft201909Dialect",
      "./draft-2020-12": "draft202012Dialect"
    };
    // Nothing is retrieved: a block's schema is all there is
    const config = jsonSchemaConfig({
      dialects: await Promise.all(Object.entries(dialects).map(async ([subpath, name]) => {
        return (await importExport(dir, subpath))[name];
      })),
      allowRetrieval: []
    });
    const { unified } = await importExport(packageDir(dir, "unified"), ".");
    const { VFile } = await importExport(packageDir(dir, "vfile"), ".");
    const { Hyperjump, rejsonParse, fromJref } = await importExport(packageDir(dir, "@hyperjump/browser"), ".");
    const lintRules = async (rule) => (await importExport(dir, `./lint/rules/${rule}`)).default;
    return { config, Hyperjump, jsonSchemaResolve, compile, jsonSchemaValidate, rejsonParse, fromJref, unified, VFile, lintRules };
  })();
  return loading;
}

// The folder of the package that code in `dir` imports by `name`, found as
// Node finds it: in `dir`'s node_modules, then in each parent's. Browser is
// json-schema's peer dependency, so an install of json-schema without its
// dev dependencies doesn't have it, and json-schema finds the site's.
function packageDir(dir, name) {
  for (let from = dir; ; from = dirname(from)) {
    const candidate = join(from, "node_modules", name);
    if (existsSync(join(candidate, "package.json"))) {
      return candidate;
    }
    if (dirname(from) === from) {
      throw Error(`'${name}' isn't installed where '${dir}' can import it`);
    }
  }
}

// Node's own import. The config is loaded by Vite, which rewrites `import()`
// to its module runner, and that's closed by the time code blocks render.
const nativeImport = new Function("specifier", "return import(specifier)");

// Imports a package's export from its directory, following its `exports`,
// including a pattern like `./lint/rules/*`.
async function importExport(dir, subpath) {
  const { exports } = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  let target;
  if (typeof exports === "string") {
    target = subpath === "." ? exports : undefined;
  } else if (subpath in exports) {
    target = exports[subpath];
  } else {
    for (const [pattern, patternTarget] of Object.entries(exports)) {
      const [prefix, suffix] = pattern.split("*");
      if (suffix !== undefined && subpath.startsWith(prefix) && subpath.endsWith(suffix)) {
        const match = subpath.slice(prefix.length, subpath.length - suffix.length);
        target = JSON.parse(JSON.stringify(patternTarget).replaceAll("*", match));
        break;
      }
    }
  }
  if (typeof target === "object") {
    target = target.import ?? target.default;
  }
  return nativeImport(pathToFileURL(join(dir, target)).href);
}
