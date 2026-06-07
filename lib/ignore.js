import { access, readFile } from "node:fs/promises";
import { constants } from "node:fs";

export async function loadIgnorePatterns(root) {
  const ignorePath = `${root.replace(/[\\\/]+$/, "")}/.mlauditignore`;

  try {
    await access(ignorePath, constants.F_OK);
  } catch {
    return [];
  }

  const raw = await readFile(ignorePath, "utf8");
  return raw
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));
}

export function createIgnoreMatcher(patterns) {
  const compiled = patterns
    .filter(Boolean)
    .map((pattern) => pattern.trim())
    .filter(Boolean)
    .map(compilePattern);

  return (relativePath) => {
    const normalized = normalizePath(relativePath);
    return compiled.some((regex) => regex.test(normalized));
  };
}

function compilePattern(pattern) {
  let normalized = normalizePath(pattern);

  if (normalized.endsWith("/")) {
    normalized = `${normalized}**`;
  }

  if (normalized.startsWith("/")) {
    normalized = normalized.slice(1);
  } else if (!normalized.includes("/")) {
    normalized = `**/${normalized}`;
  }

  return globToRegex(normalized);
}

function globToRegex(pattern) {
  let output = "^";

  for (let index = 0; index < pattern.length; index += 1) {
    const current = pattern[index];
    const next = pattern[index + 1];

    if (current === "*" && next === "*") {
      output += ".*";
      index += 1;
      continue;
    }

    if (current === "*") {
      output += "[^/]*";
      continue;
    }

    if (current === "?") {
      output += "[^/]";
      continue;
    }

    output += escapeRegex(current);
  }

  output += "$";
  return new RegExp(output, "u");
}

function escapeRegex(value) {
  return value.replace(/[|\\{}()[\]^$+?.]/gu, "\\$&");
}

export function normalizePath(value) {
  return String(value).replaceAll("\\", "/").replace(/^\.\//u, "").replace(/\/+/gu, "/");
}
