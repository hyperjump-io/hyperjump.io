import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  copyFileSync,
  readFileSync,
  existsSync,
  rmSync
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

function fixture(t) {
  const root = mkdtempSync(
    join(tmpdir(), "hyperjump-docs-")
  );

  t.after(() => {
    rmSync(root, { recursive: true, force: true });
  });

  const site = join(root, "site");
  const repos = join(root, "repos");

  const website = join(
    repos,
    "json-pointer",
    "website"
  );

  mkdirSync(join(site, "scripts"), {
    recursive: true
  });

  mkdirSync(join(site, "src/content/docs"), {
    recursive: true
  });

  mkdirSync(join(website, "guides"), {
    recursive: true
  });

  writeFileSync(
    join(site, "package.json"),
    JSON.stringify({ type: "module" })
  );

  copyFileSync(
    new URL("./fetch-content.js", import.meta.url),
    join(site, "scripts/fetch-content.js")
  );

  copyFileSync(
    new URL("../sources.js", import.meta.url),
    join(site, "sources.js")
  );

  writeFileSync(
    join(website, "README.md"),
    "# JSON Pointer\n\nRoot documentation.\n"
  );

  writeFileSync(
    join(website, "guides/README.md"),
    "# Guides\n\nNested documentation.\n"
  );

  execFileSync(
    process.execPath,
    ["scripts/fetch-content.js"],
    {
      cwd: site,
      env: {
        ...process.env,
        LOCAL_REPOS: repos
      },
      stdio: "pipe"
    }
  );

  return join(
    site,
    "src/content/docs/json-pointer"
  );
}

test("converts root README to index.md", (t) => {
  const output = fixture(t);

  assert.ok(
    existsSync(join(output, "index.md"))
  );
});

test("converts nested README to index.md", (t) => {
  const output = fixture(t);

  assert.ok(
    existsSync(join(output, "guides/index.md"))
  );

  assert.equal(
    existsSync(join(output, "guides/README.md")),
    false
  );
});

test("uses forward slashes in nested edit URLs", (t) => {
  const output = fixture(t);

  const index = join(output, "guides/index.md");
  const readme = join(output, "guides/README.md");

  const content = readFileSync(
    existsSync(index) ? index : readme,
    "utf8"
  );

  assert.ok(
    content.includes(
      "https://github.com/hyperjump-io/json-pointer/" +
      "edit/main/website/guides/README.md"
    )
  );
});
