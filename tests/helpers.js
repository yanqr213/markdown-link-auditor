import { cp, mkdtemp, rm, writeFile, mkdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export async function createTempWorkspace() {
  return mkdtemp(path.join(os.tmpdir(), "mlaudit-"));
}

export async function copyFixture(name) {
  const workspace = await createTempWorkspace();
  const source = path.resolve("fixtures", name);
  await cp(source, workspace, { recursive: true });
  return workspace;
}

export async function writeWorkspaceFiles(root, files) {
  for (const [relativePath, content] of Object.entries(files)) {
    const fullPath = path.join(root, relativePath);
    await mkdir(path.dirname(fullPath), { recursive: true });
    await writeFile(fullPath, content, "utf8");
  }
}

export async function cleanupWorkspace(root) {
  await rm(root, { recursive: true, force: true });
}
