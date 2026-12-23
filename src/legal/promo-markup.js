/** Render the promo markdown subset used by /promo/signature: headings, bold, and the summary box. */

function escapeHtml(value) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function inlineHtml(value) {
  const escaped = escapeHtml(value);
  return escaped.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
}

export function promoBlocks(source) {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks = [];
  let quote = [];

  const flushQuote = () => {
    if (!quote.length) return;
    blocks.push({ type: "summary", lines: quote });
    quote = [];
  };

  for (const raw of lines) {
    if (raw.startsWith(">")) {
      quote.push(raw.replace(/^>\s?/, ""));
      continue;
    }
    flushQuote();
    const line = raw.trimEnd();
    if (!line.trim()) continue;
    if (line.startsWith("# ")) {
      blocks.push({ type: "title", text: line.slice(2) });
      continue;
    }
    if (line.startsWith("## ")) {
      blocks.push({ type: "heading", text: line.slice(3) });
      continue;
    }
    blocks.push({ type: "paragraph", text: line });
  }
  flushQuote();
  return blocks;
}

export function promoHtml(source) {
  return promoBlocks(source).map((block) => {
    if (block.type === "title") return `<h1>${inlineHtml(block.text)}</h1>`;
    if (block.type === "heading") return `<h2>${inlineHtml(block.text)}</h2>`;
    if (block.type === "paragraph") return `<p>${inlineHtml(block.text)}</p>`;
    if (block.type === "summary") {
      const parts = [];
      let items = [];
      const flush = () => {
        if (!items.length) return;
        parts.push(`<ul>${items.join("")}</ul>`);
        items = [];
      };
      for (const line of block.lines) {
        if (line.startsWith("- ")) {
          items.push(`<li>${inlineHtml(line.slice(2))}</li>`);
          continue;
        }
        flush();
        parts.push(`<p>${inlineHtml(line)}</p>`);
      }
      flush();
      return `<aside class="summary">${parts.join("")}</aside>`;
    }
    const exhaustive = block.type;
    throw new Error(`Unhandled promo block: ${exhaustive}`);
  }).join("\n");
}
