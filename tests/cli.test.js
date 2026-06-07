import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { cleanupWorkspace, copyFixture, createTempWorkspace, writeWorkspaceFiles } from "./helpers.js";

const cliPath = path.resolve("bin", "mlaudit.js");

test("CLI exits with code 0 for a valid fixture", async () => {
  const workspace = await copyFixture("valid-docs");

  try {
    const result = spawnSync(process.execPath, [cliPath, workspace], {
      encoding: "utf8"
    });

    assert.equal(result.status, 0);
    assert.match(result.stdout, /No issues found/u);
  } finally {
    await cleanupWorkspace(workspace);
  }
});

test("CLI exits with code 1 for broken links", async () => {
  const workspace = await createTempWorkspace();
  await writeWorkspaceFiles(workspace, {
    "README.md": "# Home\n\n[Broken](missing.md)\n"
  });

  try {
    const result = spawnSync(process.execPath, [cliPath, workspace], {
      encoding: "utf8"
    });

    assert.equal(result.status, 1);
    assert.match(result.stdout, /broken-link/u);
  } finally {
    await cleanupWorkspace(workspace);
  }
});

test("CLI writes JSON reports to a file", async () => {
  const workspace = await copyFixture("valid-docs");
  const outputPath = path.join(workspace, "report.json");

  try {
    const result = spawnSync(
      process.execPath,
      [cliPath, workspace, "--format", "json", "--output", outputPath],
      { encoding: "utf8" }
    );

    const output = JSON.parse(await readFile(outputPath, "utf8"));
    assert.equal(result.status, 0);
    assert.equal(output.summary.errors, 0);
  } finally {
    await cleanupWorkspace(workspace);
  }
});

test("CLI loads config files", async () => {
  const workspace = await createTempWorkspace();
  await writeWorkspaceFiles(workspace, {
    "mlaudit.config.json": JSON.stringify({ ignore: ["drafts/"], format: "json" }, null, 2),
    "README.md": "# Home\n",
    "drafts/bad.md": "# Draft\n\n[Broken](missing.md)\n"
  });

  try {
    const result = spawnSync(process.execPath, [cliPath, workspace], {
      encoding: "utf8"
    });

    const parsed = JSON.parse(result.stdout);
    assert.equal(parsed.summary.errors, 0);
    assert.equal(parsed.summary.markdownFiles, 1);
  } finally {
    await cleanupWorkspace(workspace);
  }
});

test("CLI lets explicit flags override config defaults", async () => {
  const workspace = await createTempWorkspace();
  await writeWorkspaceFiles(workspace, {
    "mlaudit.config.json": JSON.stringify({ format: "json" }, null, 2),
    "README.md": "# Home\n"
  });

  try {
    const result = spawnSync(process.execPath, [cliPath, workspace, "--format", "text"], {
      encoding: "utf8"
    });

    assert.equal(result.status, 0);
    assert.match(result.stdout, /Markdown Link Auditor/u);
  } finally {
    await cleanupWorkspace(workspace);
  }
});
