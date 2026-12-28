import { test } from "node:test";
import assert from "node:assert/strict";
import siteLinks from "./site-links.js";

const fileURL = new URL(
  "../src/content/docs/json-pointer/guides/index.md",
  import.meta.url
);

function rewrite(url, kind = "link") {
  const plugin = siteLinks({ fileURL });
  const node = { url };

  plugin[kind](node, {
    setProperty(target, key, value) {
      target[key] = value;
    }
  });

  return node.url;
}

test("rewrites relative documentation links", () => {
  assert.equal(
    rewrite("../README.md"),
    "/json-pointer/"
  );
});

test("preserves fragments when rewriting links", () => {
  assert.equal(
    rewrite("../README.md#usage"),
    "/json-pointer/#usage"
  );
});

test("rewrites links to files outside website", () => {
  assert.equal(
    rewrite("../../src/index.js"),
    "https://github.com/hyperjump-io/json-pointer/blob/main/src/index.js"
  );
});

test("rewrites reference-style link definitions", () => {
  assert.equal(
    rewrite("../README.md", "definition"),
    "/json-pointer/"
  );
});

test("preserves external links", () => {
  const url = "https://example.com/";
  assert.equal(rewrite(url), url);
});

test("preserves same-page fragments", () => {
  assert.equal(rewrite("#usage"), "#usage");
});
