import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { constants } from "node:fs";

const DEFAULT_CONFIG = {
  root: null,
  ignore: [],
  entryDocs: [],
  checkRemote: false,
  failOn: "error",
  format: "text",
  remoteTimeoutMs: 5000
};

export async function loadConfig(root, explicitPath) {
  const candidates = explicitPath
    ? [path.resolve(root, explicitPath)]
    : [
        path.resolve(root, "mlaudit.config.json"),
        path.resolve(root, ".mlauditrc.json")
      ];

  for (const candidate of candidates) {
    if (!(await fileExists(candidate))) {
      continue;
    }

    const raw = await readFile(candidate, "utf8");
    const parsed = JSON.parse(raw);

    return {
      configPath: candidate,
      config: {
        ...DEFAULT_CONFIG,
        ...parsed,
        ignore: Array.isArray(parsed.ignore) ? parsed.ignore : DEFAULT_CONFIG.ignore,
        entryDocs: Array.isArray(parsed.entryDocs)
          ? parsed.entryDocs
          : DEFAULT_CONFIG.entryDocs
      }
    };
  }

  return {
    configPath: path.resolve(root, "mlaudit.config.json"),
    config: { ...DEFAULT_CONFIG }
  };
}

async function fileExists(targetPath) {
  try {
    await access(targetPath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}
