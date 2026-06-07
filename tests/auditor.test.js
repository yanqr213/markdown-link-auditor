import test from "node:test";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { auditProject } from "../lib/auditor.js";
import { cleanupWorkspace, copyFixture, createTempWorkspace, writeWorkspaceFiles } from "./helpers.js";

test("auditProject succeeds on a valid fixture", async () => {
  const workspace = await copyFixture("valid-docs");

  try {
    const result = await auditProject(workspace);
    assert.equal(result.summary.errors, 0);
  } finally {
    await cleanupWorkspace(workspace);
  }
});

test("auditProject reports broken relative links", async () => {
  const workspace = await createTempWorkspace();
  await writeWorkspaceFiles(workspace, {
    "README.md": "# Home\n\n[Broken](guide/missing.md)\n"
  });

  try {
    const result = await auditProject(workspace);
    assert.equal(result.summary.errors, 1);
    assert.equal(result.findings[0].rule, "broken-link");
  } finally {
    await cleanupWorkspace(workspace);
  }
});

test("auditProject reports broken anchors", async () => {
  const workspace = await createTempWorkspace();
  await writeWorkspaceFiles(workspace, {
    "README.md": "# Home\n\n[Guide](guide.md#missing)\n",
    "guide.md": "# Guide\n"
  });

  try {
    const result = await auditProject(workspace);
    assert.equal(result.findings[0].rule, "broken-anchor");
  } finally {
    await cleanupWorkspace(workspace);
  }
});

test("auditProject reports missing image alt text", async () => {
  const workspace = await createTempWorkspace();
  await writeWorkspaceFiles(workspace, {
    "README.md": "# Home\n\n![](diagram.svg)\n",
    "diagram.svg": "<svg></svg>\n"
  });

  try {
    const result = await auditProject(workspace);
    assert.equal(result.summary.warnings, 1);
    assert.equal(result.findings[0].rule, "missing-image-alt");
  } finally {
    await cleanupWorkspace(workspace);
  }
});

test("auditProject reports duplicate headings", async () => {
  const workspace = await createTempWorkspace();
  await writeWorkspaceFiles(workspace, {
    "README.md": "# Home\n\n## Install\n\n## Install\n"
  });

  try {
    const result = await auditProject(workspace);
    assert.equal(result.findings[0].rule, "duplicate-heading");
  } finally {
    await cleanupWorkspace(workspace);
  }
});

test("auditProject reports orphan documents", async () => {
  const workspace = await createTempWorkspace();
  await writeWorkspaceFiles(workspace, {
    "README.md": "# Home\n\n[Guide](guide.md)\n",
    "guide.md": "# Guide\n",
    "orphan.md": "# Orphan\n"
  });

  try {
    const result = await auditProject(workspace);
    assert.equal(result.findings.at(-1).rule, "orphan-document");
  } finally {
    await cleanupWorkspace(workspace);
  }
});

test("auditProject respects .mlauditignore", async () => {
  const workspace = await createTempWorkspace();
  await writeWorkspaceFiles(workspace, {
    ".mlauditignore": "drafts/\n",
    "README.md": "# Home\n",
    "drafts/bad.md": "# Draft\n\n[Broken](missing.md)\n"
  });

  try {
    const result = await auditProject(workspace);
    assert.equal(result.summary.errors, 0);
    assert.equal(result.summary.markdownFiles, 1);
  } finally {
    await cleanupWorkspace(workspace);
  }
});

test("auditProject respects ignore patterns from options", async () => {
  const workspace = await createTempWorkspace();
  await writeWorkspaceFiles(workspace, {
    "README.md": "# Home\n",
    "notes/bad.md": "# Notes\n\n[Broken](missing.md)\n"
  });

  try {
    const result = await auditProject(workspace, { ignore: ["notes/"] });
    assert.equal(result.summary.markdownFiles, 1);
  } finally {
    await cleanupWorkspace(workspace);
  }
});

test("auditProject supports root-relative links", async () => {
  const workspace = await createTempWorkspace();
  await writeWorkspaceFiles(workspace, {
    "README.md": "# Home\n\n[Guide](/guide.md)\n",
    "guide.md": "# Guide\n"
  });

  try {
    const result = await auditProject(workspace);
    assert.equal(result.summary.errors, 0);
  } finally {
    await cleanupWorkspace(workspace);
  }
});

test("auditProject checks remote links when enabled", async () => {
  const workspace = await createTempWorkspace();
  await writeWorkspaceFiles(workspace, {
    "README.md": "# Home\n\n[Remote](https://127.0.0.1:1/not-there)\n"
  });

  try {
    const result = await auditProject(workspace, { checkRemote: true, remoteTimeoutMs: 100 });
    assert.equal(result.findings[0].rule, "remote-link");
  } finally {
    await cleanupWorkspace(workspace);
  }
});

test("auditProject uses explicit entry docs for orphan detection", async () => {
  const workspace = await createTempWorkspace();
  await writeWorkspaceFiles(workspace, {
    "docs/start.md": "# Start\n",
    "docs/reference.md": "# Reference\n"
  });

  try {
    const result = await auditProject(workspace, { entryDocs: ["docs/start.md"] });
    assert.equal(result.findings.length, 1);
    assert.equal(result.findings[0].file, "docs/reference.md");
  } finally {
    await cleanupWorkspace(workspace);
  }
});

test("auditProject loads directory links via README fallback", async () => {
  const workspace = await createTempWorkspace();
  await writeWorkspaceFiles(workspace, {
    "README.md": "# Home\n\n[Guide](guide/)\n",
    "guide/README.md": "# Guide\n"
  });

  try {
    const result = await auditProject(workspace);
    assert.equal(result.summary.errors, 0);
  } finally {
    await cleanupWorkspace(workspace);
  }
});
