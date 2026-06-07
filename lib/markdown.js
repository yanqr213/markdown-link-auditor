export function parseMarkdown(content) {
  const lines = content.split(/\r?\n/u);
  const headings = [];
  const links = [];
  const images = [];
  let inFence = false;
  let fenceMarker = "";

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const trimmed = line.trim();
    const fenceMatch = trimmed.match(/^(```+|~~~+)/u);

    if (fenceMatch) {
      const marker = fenceMatch[1][0];

      if (!inFence) {
        inFence = true;
        fenceMarker = marker;
        continue;
      }

      if (fenceMarker === marker) {
        inFence = false;
        fenceMarker = "";
        continue;
      }
    }

    if (inFence) {
      continue;
    }

    const headingMatch = line.match(/^(#{1,6})\s+(.*?)\s*$/u);

    if (headingMatch) {
      headings.push({
        depth: headingMatch[1].length,
        line: index + 1,
        text: sanitizeHeadingText(headingMatch[2])
      });
    }

    const tokenRegex = /(!)?\[([^\]]*)\]\(([^)]+)\)/gu;
    let match = tokenRegex.exec(line);

    while (match) {
      const target = extractLinkTarget(match[3]);

      if (target) {
        const item = {
          line: index + 1,
          text: match[2],
          target
        };

        if (match[1] === "!") {
          images.push({ ...item, alt: match[2] });
        } else {
          links.push(item);
        }
      }

      match = tokenRegex.exec(line);
    }
  }

  return {
    headings,
    anchors: buildHeadingAnchors(headings),
    links,
    images
  };
}

export function slugifyHeading(value) {
  return stripInlineMarkdown(value)
    .normalize("NFKD")
    .toLowerCase()
    .replace(/['’]/gu, "")
    .replace(/[^\p{Letter}\p{Number}\s-]/gu, "")
    .trim()
    .replace(/\s+/gu, "-")
    .replace(/-+/gu, "-");
}

export function buildHeadingAnchors(headings) {
  const counts = new Map();

  return headings.map((heading) => {
    const baseSlug = slugifyHeading(heading.text);
    const seen = counts.get(baseSlug) ?? 0;
    counts.set(baseSlug, seen + 1);

    return {
      ...heading,
      baseSlug,
      slug: seen === 0 ? baseSlug : `${baseSlug}-${seen}`
    };
  });
}

function extractLinkTarget(rawTarget) {
  const trimmed = rawTarget.trim();

  if (!trimmed) {
    return "";
  }

  if (trimmed.startsWith("<") && trimmed.endsWith(">")) {
    return trimmed.slice(1, -1);
  }

  const titleSeparator = trimmed.search(/\s+"/u);
  return titleSeparator === -1 ? trimmed : trimmed.slice(0, titleSeparator);
}

function sanitizeHeadingText(value) {
  return stripInlineMarkdown(value.replace(/\s+#+\s*$/u, "")).trim();
}

function stripInlineMarkdown(value) {
  return String(value)
    .replace(/!\[([^\]]*)\]\([^)]+\)/gu, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/gu, "$1")
    .replace(/`([^`]+)`/gu, "$1")
    .replace(/<[^>]+>/gu, "")
    .replace(/[*_~]/gu, "")
    .replace(/\s+/gu, " ");
}
