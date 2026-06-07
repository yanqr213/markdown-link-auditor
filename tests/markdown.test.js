import test from "node:test";
import assert from "node:assert/strict";
import { buildHeadingAnchors, parseMarkdown, slugifyHeading } from "../lib/markdown.js";

test("slugifyHeading creates GitHub-like slugs", () => {
  assert.equal(slugifyHeading("Hello, World!"), "hello-world");
  assert.equal(slugifyHeading("API & SDK Overview"), "api-sdk-overview");
});

test("buildHeadingAnchors appends numeric suffixes for duplicates", () => {
  const anchors = buildHeadingAnchors([
    { text: "Intro", line: 1, depth: 1 },
    { text: "Intro", line: 2, depth: 2 }
  ]);

  assert.deepEqual(
    anchors.map((anchor) => anchor.slug),
    ["intro", "intro-1"]
  );
});

test("parseMarkdown extracts headings, links, and images", () => {
  const parsed = parseMarkdown([
    "# Title",
    "See [Guide](guide.md#install).",
    "![Diagram](diagram.svg)"
  ].join("\n"));

  assert.equal(parsed.headings[0].text, "Title");
  assert.equal(parsed.links[0].target, "guide.md#install");
  assert.equal(parsed.images[0].target, "diagram.svg");
});

test("parseMarkdown ignores links inside fenced code blocks", () => {
  const parsed = parseMarkdown([
    "```md",
    "[Ignored](missing.md)",
    "```",
    "[Included](guide.md)"
  ].join("\n"));

  assert.equal(parsed.links.length, 1);
  assert.equal(parsed.links[0].target, "guide.md");
});
