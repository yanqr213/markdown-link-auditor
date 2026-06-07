import { access, readdir, readFile } from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";
import { createIgnoreMatcher, loadIgnorePatterns, normalizePath } from "./ignore.js";
import { parseMarkdown } from "./markdown.js";

const MARKDOWN_EXTENSIONS = new Set([".md", ".markdown", ".mdown", ".mkd"]);

export async function auditProject(root, options = {}) {
  const absoluteRoot = path.resolve(root);
  const ignorePatterns = [
    ...(await loadIgnorePatterns(absoluteRoot)),
    ...(options.ignore ?? [])
  ];
  const shouldIgnore = createIgnoreMatcher(ignorePatterns);
  const files = await walkFiles(absoluteRoot, absoluteRoot, shouldIgnore);
  const markdownFiles = files.filter((filePath) => isMarkdownFile(filePath));
  const documents = new Map();
  const findings = [];
  const inboundLinks = new Map();
  let totalLinks = 0;
  let totalImages = 0;
  let remoteChecked = 0;

  for (const relativePath of markdownFiles) {
    const fullPath = path.join(absoluteRoot, relativePath);
    const content = await readFile(fullPath, "utf8");
    const parsed = parseMarkdown(content);
    const anchorSet = new Set(parsed.anchors.map((anchor) => anchor.slug));
    documents.set(relativePath, { relativePath, fullPath, ...parsed, anchorSet });
    inboundLinks.set(relativePath, inboundLinks.get(relativePath) ?? new Set());
    totalLinks += parsed.links.length;
    totalImages += parsed.images.length;

    const duplicates = new Map();

    for (const anchor of parsed.anchors) {
      const firstLine = duplicates.get(anchor.baseSlug);

      if (firstLine) {
        findings.push(
          createFinding(
            "warning",
            "duplicate-heading",
            relativePath,
            anchor.line,
            `Heading "${anchor.text}" duplicates the earlier slug "${anchor.baseSlug}" from line ${firstLine}.`
          )
        );
      } else {
        duplicates.set(anchor.baseSlug, anchor.line);
      }
    }

    for (const image of parsed.images) {
      if (!image.alt.trim()) {
        findings.push(
          createFinding(
            "warning",
            "missing-image-alt",
            relativePath,
            image.line,
            `Image "${image.target}" is missing alt text.`
          )
        );
      }
    }
  }

  const remoteCache = new Map();

  for (const document of documents.values()) {
    for (const link of document.links) {
      await inspectReference({
        root: absoluteRoot,
        source: document,
        reference: link,
        type: "link",
        documents,
        inboundLinks,
        findings,
        options,
        remoteCache,
        onRemoteChecked: () => {
          remoteChecked += 1;
        }
      });
    }

    for (const image of document.images) {
      await inspectReference({
        root: absoluteRoot,
        source: document,
        reference: image,
        type: "image",
        documents,
        inboundLinks,
        findings,
        options,
        remoteCache,
        onRemoteChecked: () => {
          remoteChecked += 1;
        }
      });
    }
  }

  const entryDocs = detectEntryDocs(markdownFiles, options.entryDocs ?? []);

  for (const relativePath of markdownFiles) {
    if (entryDocs.has(relativePath)) {
      continue;
    }

    const inbound = inboundLinks.get(relativePath);

    if (!inbound || inbound.size === 0) {
      findings.push(
        createFinding(
          "warning",
          "orphan-document",
          relativePath,
          1,
          "Markdown document is not linked from any other scanned Markdown file."
        )
      );
    }
  }

  findings.sort(sortFindings);

  return {
    root: absoluteRoot,
    options: {
      checkRemote: options.checkRemote === true,
      failOn: options.failOn ?? "error",
      format: options.format ?? "text",
      ignore: ignorePatterns,
      entryDocs: [...entryDocs]
    },
    summary: {
      errors: findings.filter((finding) => finding.severity === "error").length,
      warnings: findings.filter((finding) => finding.severity === "warning").length,
      files: files.length,
      markdownFiles: markdownFiles.length,
      links: totalLinks,
      images: totalImages,
      remoteChecked
    },
    findings
  };
}

async function inspectReference(context) {
  const { source, reference, type, documents, inboundLinks, findings, options } = context;
  const target = reference.target;

  if (isExternalTarget(target)) {
    if (!options.checkRemote || !/^https?:\/\//iu.test(target)) {
      return;
    }

    const outcome = await checkRemoteTarget(target, options.remoteTimeoutMs ?? 5000, context.remoteCache);

    if (outcome.fresh) {
      context.onRemoteChecked();
    }

    if (!outcome.ok) {
      findings.push(
        createFinding(
          "error",
          "remote-link",
          source.relativePath,
          reference.line,
          `Remote ${type} target "${target}" returned ${outcome.status ?? "an error"}.`
        )
      );
    }

    return;
  }

  const resolved = resolveLocalReference(source.relativePath, target);

  if (resolved.outsideRoot) {
    findings.push(
      createFinding(
        "error",
        type === "image" ? "missing-image" : "broken-link",
        source.relativePath,
        reference.line,
        `${capitalize(type)} target "${target}" points outside the scanned root.`
      )
    );
    return;
  }

  const targetPath = resolved.relativePath ?? source.relativePath;
  const fullPath = path.join(context.root, targetPath);
  const existingPath = await resolveExistingPath(fullPath);

  if (!existingPath) {
    findings.push(
      createFinding(
        "error",
        type === "image" ? "missing-image" : "broken-link",
        source.relativePath,
        reference.line,
        `${capitalize(type)} target "${target}" does not exist.`
      )
    );
    return;
  }

  const normalizedExistingPath = normalizePath(path.relative(context.root, existingPath));
  const fragment = normalizeFragment(resolved.fragment);

  if (type === "link" && isMarkdownFile(normalizedExistingPath) && normalizedExistingPath !== source.relativePath) {
    inboundLinks.get(normalizedExistingPath)?.add(source.relativePath);
  }

  if (fragment) {
    const targetDocument =
      documents.get(normalizedExistingPath) ??
      (isMarkdownFile(normalizedExistingPath)
        ? {
            ...parseMarkdown(await readFile(existingPath, "utf8")),
            relativePath: normalizedExistingPath,
            anchorSet: new Set()
          }
        : null);

    if (!targetDocument || !targetDocument.anchorSet.has(fragment)) {
      findings.push(
        createFinding(
          "error",
          "broken-anchor",
          source.relativePath,
          reference.line,
          `Anchor "#${fragment}" does not exist in "${normalizedExistingPath}".`
        )
      );
    }
  }
}

async function walkFiles(root, currentDir, shouldIgnore) {
  const entries = await readdir(currentDir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    const relativePath = normalizePath(path.relative(root, fullPath));

    if (shouldIgnore(relativePath)) {
      continue;
    }

    if (entry.isDirectory()) {
      files.push(...(await walkFiles(root, fullPath, shouldIgnore)));
    } else if (entry.isFile()) {
      files.push(relativePath);
    }
  }

  return files;
}

function detectEntryDocs(markdownFiles, explicitEntries) {
  const normalizedFiles = markdownFiles.map((value) => normalizePath(value));
  const normalizedSet = new Set(normalizedFiles);

  if (explicitEntries.length > 0) {
    return new Set(
      explicitEntries
        .map((entry) => normalizePath(entry))
        .filter((entry) => normalizedSet.has(entry))
    );
  }

  const defaults = normalizedFiles.filter((filePath) =>
    ["README.md", "README.markdown", "index.md"].includes(path.posix.basename(filePath))
  );

  if (defaults.length > 0) {
    return new Set(defaults.filter((filePath) => !filePath.includes("/")) || defaults);
  }

  return new Set(normalizedFiles.length > 0 ? [normalizedFiles[0]] : []);
}

function resolveLocalReference(sourceRelativePath, target) {
  const [rawPath, rawFragment = ""] = target.split("#");
  const normalizedFragment = normalizeFragment(rawFragment);

  if (!rawPath) {
    return {
      relativePath: sourceRelativePath,
      fragment: normalizedFragment,
      outsideRoot: false
    };
  }

  const baseDirectory = path.posix.dirname(normalizePath(sourceRelativePath));
  const candidate = rawPath.startsWith("/")
    ? normalizePath(rawPath.slice(1))
    : normalizePath(path.posix.normalize(path.posix.join(baseDirectory, rawPath)));

  if (candidate.startsWith("../")) {
    return {
      relativePath: candidate,
      fragment: normalizedFragment,
      outsideRoot: true
    };
  }

  return {
    relativePath: candidate,
    fragment: normalizedFragment,
    outsideRoot: false
  };
}

async function resolveExistingPath(fullPath) {
  if (await pathExists(fullPath)) {
    return fullPath;
  }

  const readmeCandidate = path.join(fullPath, "README.md");
  if (await pathExists(readmeCandidate)) {
    return readmeCandidate;
  }

  const indexCandidate = path.join(fullPath, "index.md");
  if (await pathExists(indexCandidate)) {
    return indexCandidate;
  }

  return null;
}

async function pathExists(targetPath) {
  try {
    await access(targetPath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

function isMarkdownFile(filePath) {
  return MARKDOWN_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

function isExternalTarget(target) {
  return /^(?:[a-z][a-z0-9+.-]*:)?\/\//iu.test(target) || /^[a-z][a-z0-9+.-]*:/iu.test(target);
}

function normalizeFragment(fragment) {
  return decodeURIComponent(fragment ?? "").trim().toLowerCase();
}

async function checkRemoteTarget(target, timeoutMs, cache) {
  if (cache.has(target)) {
    return { ...cache.get(target), fresh: false };
  }

  let response;
  let status = null;

  try {
    response = await fetch(target, {
      method: "HEAD",
      signal: AbortSignal.timeout(timeoutMs)
    });
    status = response.status;

    if ([405, 501].includes(response.status)) {
      response = await fetch(target, {
        method: "GET",
        signal: AbortSignal.timeout(timeoutMs)
      });
      status = response.status;
    }

    const outcome = {
      ok: response.ok || (response.status >= 300 && response.status < 400),
      status,
      fresh: true
    };
    cache.set(target, outcome);
    return outcome;
  } catch {
    const outcome = {
      ok: false,
      status,
      fresh: true
    };
    cache.set(target, outcome);
    return outcome;
  }
}

function createFinding(severity, rule, file, line, message) {
  return { severity, rule, file, line, message };
}

function sortFindings(left, right) {
  return (
    left.file.localeCompare(right.file) ||
    left.line - right.line ||
    left.rule.localeCompare(right.rule)
  );
}

function capitalize(value) {
  return `${value[0].toUpperCase()}${value.slice(1)}`;
}
