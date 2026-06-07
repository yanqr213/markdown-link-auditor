#!/usr/bin/env node

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { auditProject } from "../lib/auditor.js";
import { loadConfig } from "../lib/config.js";
import {
  formatMarkdownReport,
  formatResultAsJson,
  formatTextReport
} from "../lib/reporters.js";

const HELP_TEXT = `markdown-link-auditor

Usage:
  mlaudit [path] [options]

Options:
  --format <text|json|markdown>  Output format. Default: text
  --output <file>                Write the report to a file
  --check-remote                 Check http(s) links with fetch + HEAD/GET fallback
  --ignore <pattern>             Add an ignore glob. Can be repeated
  --entry <file>                 Mark a Markdown file as an entry doc. Can be repeated
  --config <file>                Load config from mlaudit.config.json or .mlauditrc.json
  --fail-on <error|warning|none> Exit threshold. Default: error
  --remote-timeout <ms>          Timeout for remote checks. Default: 5000
  --version                      Print the current version
  --help                         Show this help
`;

async function main(argv) {
  const args = parseArgs(argv);

  if (args.help) {
    process.stdout.write(`${HELP_TEXT}\n`);
    return 0;
  }

  if (args.version) {
    process.stdout.write(`${await readPackageVersion()}\n`);
    return 0;
  }

  const requestedRoot = path.resolve(args.root ?? process.cwd());
  const loaded = await loadConfig(requestedRoot, args.configPath);
  const finalRoot =
    args.root || !loaded.config.root
      ? requestedRoot
      : path.resolve(path.dirname(loaded.configPath), loaded.config.root);

  const options = mergeOptions(loaded.config, args);
  const result = await auditProject(finalRoot, options);
  const report = formatReport(result, options.format);

  if (args.outputPath) {
    const absoluteOutputPath = path.resolve(args.outputPath);
    await mkdir(path.dirname(absoluteOutputPath), { recursive: true });
    await writeFile(absoluteOutputPath, report, "utf8");
  } else {
    process.stdout.write(report);
    if (!report.endsWith("\n")) {
      process.stdout.write("\n");
    }
  }

  return shouldFail(result.summary, options.failOn) ? 1 : 0;
}

function parseArgs(argv) {
  const args = {
    root: null,
    format: null,
    outputPath: null,
    checkRemote: false,
    ignore: [],
    entryDocs: [],
    failOn: null,
    remoteTimeoutMs: null,
    configPath: null,
    help: false,
    version: false
  };

  const values = [...argv];

  while (values.length > 0) {
    const current = values.shift();

    if (!current) {
      continue;
    }

    if (!current.startsWith("--") && !args.root) {
      args.root = current;
      continue;
    }

    switch (current) {
      case "--format":
        args.format = normalizeFormat(expectValue(values, current));
        break;
      case "--output":
        args.outputPath = expectValue(values, current);
        break;
      case "--check-remote":
        args.checkRemote = true;
        break;
      case "--ignore":
        args.ignore.push(expectValue(values, current));
        break;
      case "--entry":
        args.entryDocs.push(expectValue(values, current));
        break;
      case "--config":
        args.configPath = expectValue(values, current);
        break;
      case "--fail-on":
        args.failOn = normalizeFailOn(expectValue(values, current));
        break;
      case "--remote-timeout":
        args.remoteTimeoutMs = parsePositiveInteger(expectValue(values, current), current);
        break;
      case "--help":
        args.help = true;
        break;
      case "--version":
        args.version = true;
        break;
      default:
        throw new Error(`Unknown argument: ${current}`);
    }
  }

  return args;
}

function mergeOptions(config, args) {
  return {
    ignore: [...(config.ignore ?? []), ...(args.ignore ?? [])],
    entryDocs:
      args.entryDocs.length > 0 ? args.entryDocs : (config.entryDocs ?? []),
    checkRemote: args.checkRemote || config.checkRemote === true,
    failOn: args.failOn ?? config.failOn ?? "error",
    format: args.format ?? config.format ?? "text",
    remoteTimeoutMs: args.remoteTimeoutMs ?? config.remoteTimeoutMs ?? 5000
  };
}

function normalizeFormat(value) {
  const normalized = String(value).toLowerCase();

  if (normalized === "md") {
    return "markdown";
  }

  if (!["text", "json", "markdown"].includes(normalized)) {
    throw new Error(`Unsupported format: ${value}`);
  }

  return normalized;
}

function normalizeFailOn(value) {
  const normalized = String(value).toLowerCase();

  if (!["error", "warning", "none"].includes(normalized)) {
    throw new Error(`Unsupported fail-on value: ${value}`);
  }

  return normalized;
}

function formatReport(result, format) {
  if (format === "json") {
    return formatResultAsJson(result);
  }

  if (format === "markdown") {
    return formatMarkdownReport(result);
  }

  return formatTextReport(result);
}

function shouldFail(summary, failOn) {
  if (failOn === "none") {
    return false;
  }

  if (failOn === "warning") {
    return summary.errors + summary.warnings > 0;
  }

  return summary.errors > 0;
}

function expectValue(values, flag) {
  const next = values.shift();

  if (!next || next.startsWith("--")) {
    throw new Error(`Expected a value after ${flag}`);
  }

  return next;
}

function parsePositiveInteger(value, flag) {
  const parsed = Number.parseInt(value, 10);

  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Expected a positive integer after ${flag}`);
  }

  return parsed;
}

async function readPackageVersion() {
  const packageJsonPath = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../package.json");
  const raw = await readFile(packageJsonPath, "utf8");
  return JSON.parse(raw).version;
}

main(process.argv.slice(2))
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error) => {
    process.stderr.write(`mlaudit: ${error.message}\n`);
    process.exitCode = 1;
  });
