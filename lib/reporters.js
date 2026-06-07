export function formatTextReport(result) {
  const lines = [
    "Markdown Link Auditor",
    `Root: ${result.root}`,
    `Markdown files: ${result.summary.markdownFiles}`,
    `Links: ${result.summary.links} | Images: ${result.summary.images} | Remote checked: ${result.summary.remoteChecked}`,
    `Errors: ${result.summary.errors} | Warnings: ${result.summary.warnings}`
  ];

  if (result.findings.length === 0) {
    lines.push("", "No issues found.");
    return lines.join("\n");
  }

  lines.push("");

  for (const finding of result.findings) {
    const location = `${finding.file}:${finding.line}`;
    lines.push(`[${finding.severity.toUpperCase()}] ${location} ${finding.rule} - ${finding.message}`);
  }

  return lines.join("\n");
}

export function formatMarkdownReport(result) {
  const lines = [
    "# Markdown Link Audit Report",
    "",
    `- Root: \`${result.root}\``,
    `- Markdown files: ${result.summary.markdownFiles}`,
    `- Links: ${result.summary.links}`,
    `- Images: ${result.summary.images}`,
    `- Remote checked: ${result.summary.remoteChecked}`,
    `- Errors: ${result.summary.errors}`,
    `- Warnings: ${result.summary.warnings}`,
    ""
  ];

  if (result.findings.length === 0) {
    lines.push("No issues found.");
    return lines.join("\n");
  }

  lines.push("| Severity | File | Line | Rule | Message |");
  lines.push("| --- | --- | ---: | --- | --- |");

  for (const finding of result.findings) {
    lines.push(
      `| ${finding.severity} | \`${finding.file}\` | ${finding.line} | ${finding.rule} | ${escapePipe(
        finding.message
      )} |`
    );
  }

  return lines.join("\n");
}

export function formatResultAsJson(result) {
  return JSON.stringify(result, null, 2);
}

function escapePipe(value) {
  return String(value).replaceAll("|", "\\|");
}
