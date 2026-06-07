import test from "node:test";
import assert from "node:assert/strict";
import { formatMarkdownReport, formatResultAsJson, formatTextReport } from "../lib/reporters.js";

const sampleResult = {
  root: "/tmp/site",
  summary: {
    errors: 1,
    warnings: 1,
    files: 2,
    markdownFiles: 2,
    links: 3,
    images: 1,
    remoteChecked: 0
  },
  findings: [
    { severity: "error", file: "README.md", line: 3, rule: "broken-link", message: "Missing target." },
    { severity: "warning", file: "guide.md", line: 5, rule: "missing-image-alt", message: "Missing alt." }
  ]
};

test("formatTextReport includes summary and findings", () => {
  const output = formatTextReport(sampleResult);
  assert.match(output, /Markdown Link Auditor/u);
  assert.match(output, /\[ERROR\]/u);
});

test("formatMarkdownReport renders a markdown table", () => {
  const output = formatMarkdownReport(sampleResult);
  assert.match(output, /\| Severity \| File \|/u);
  assert.match(output, /broken-link/u);
});

test("formatResultAsJson returns parseable JSON", () => {
  const output = formatResultAsJson(sampleResult);
  const parsed = JSON.parse(output);
  assert.equal(parsed.summary.errors, 1);
});
