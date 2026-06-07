# markdown-link-auditor

`markdown-link-auditor` 是一个零构建、默认离线的 Node.js CLI，用于审计开源仓库中的 Markdown 文档质量。它会检查相对链接、标题锚点、图片 alt、重复标题、孤立文档，并输出适合本地排查或 CI 使用的文本、JSON、Markdown 报告。

## 中文说明

### 功能特性

- 检查 Markdown 相对链接和图片路径是否存在
- 校验 `#anchor` 与跨文件锚点是否能命中标题 slug
- 检测空图片 alt 文本
- 检测同一文档中的重复标题 slug 冲突
- 检测未被其他文档引用的孤立 Markdown 文档
- 支持 `.mlauditignore`、CLI `--ignore` 和 JSON 配置文件
- 输出 `text`、`json`、`markdown` 三种报告格式
- 默认不联网，只有传入 `--check-remote` 时才检查 `http(s)` 链接
- 根据 `--fail-on` 控制 CI 退出码

### 快速开始

```bash
npm install
npm test
node bin/mlaudit.js fixtures/valid-docs
```

如果你想全局使用，也可以在仓库中执行：

```bash
npm link
mlaudit .
```

### 命令行

```bash
mlaudit [path] [options]
```

常用参数：

- `--format text|json|markdown` 报告格式，默认 `text`
- `--output <file>` 将报告写入文件
- `--check-remote` 检查 `http(s)` 远程链接
- `--ignore <pattern>` 追加忽略规则，可重复使用
- `--entry <file>` 指定入口文档，用于孤立文档分析
- `--config <file>` 指定配置文件
- `--fail-on error|warning|none` 控制退出阈值，默认 `error`
- `--remote-timeout <ms>` 远程检查超时，默认 `5000`

### 配置

工具会自动查找以下配置文件之一：

- `mlaudit.config.json`
- `.mlauditrc.json`

示例：

```json
{
  "ignore": ["drafts/", "vendor/**"],
  "entryDocs": ["README.md", "docs/start.md"],
  "format": "markdown",
  "failOn": "warning",
  "checkRemote": false,
  "remoteTimeoutMs": 5000
}
```

也支持 `.mlauditignore`：

```gitignore
# skip generated docs
dist-docs/
drafts/**
```

### CI 示例

```yaml
name: Docs Audit

on:
  pull_request:
  push:
    branches: [main]

jobs:
  mlaudit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm test
      - run: node bin/mlaudit.js . --format markdown --output mlaudit-report.md
```

### 限制

- 目前聚焦常见 Markdown 内联链接语法，不解析所有扩展语法
- 远程检查只使用 Node 内置 `fetch`，采用 `HEAD`，遇到 `405/501` 时回退到 `GET`
- 孤立文档分析基于扫描到的 Markdown 文件之间的引用关系，不包含站点生成器的隐式导航
- 标题 slug 目标以常见 GitHub 风格为准，少数平台的自定义 slug 规则可能不同

## English

### Overview

`markdown-link-auditor` is an offline-first Node.js CLI for checking Markdown link integrity and documentation hygiene in source repositories. It validates local links, heading anchors, image alt text, duplicate heading slugs, orphaned docs, and can emit human-friendly or machine-readable reports for CI.

### Quick Start

```bash
npm install
npm test
node bin/mlaudit.js fixtures/valid-docs
```

To install the CLI command locally:

```bash
npm link
mlaudit .
```

### CLI

```bash
mlaudit [path] [options]
```

Common options:

- `--format text|json|markdown`
- `--output <file>`
- `--check-remote`
- `--ignore <pattern>`
- `--entry <file>`
- `--config <file>`
- `--fail-on error|warning|none`
- `--remote-timeout <ms>`

### Configuration

The CLI automatically loads either `mlaudit.config.json` or `.mlauditrc.json`.

Example:

```json
{
  "ignore": ["drafts/", "vendor/**"],
  "entryDocs": ["README.md", "docs/start.md"],
  "format": "json",
  "failOn": "error"
}
```

`.mlauditignore` is also supported for path-based exclusions.

### CI

The repository ships with [`.github/workflows/ci.yml`](./.github/workflows/ci.yml), which runs:

- `npm test`
- `node --check` on the CLI and core library files

### Limitations

- The parser currently focuses on common inline Markdown link syntax instead of every Markdown extension
- Remote validation is opt-in and limited to built-in `fetch`
- Orphan detection is based on discovered Markdown-to-Markdown references only
- Slug validation follows a GitHub-like convention, which may differ from custom site generators

## Development

- Test: `npm test`
- Syntax check: `npm run check`
- Example docs: [`fixtures/valid-docs`](./fixtures/valid-docs)

## License

MIT. See [LICENSE](./LICENSE).
