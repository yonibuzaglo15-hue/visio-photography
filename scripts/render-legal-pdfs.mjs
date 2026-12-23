import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { promoHtml } from "../src/legal/promo-markup.js";
import { BUSINESS_LINE, PUBLIC_TERMS } from "../src/legal/terms.js";
import { SUBSCRIPTION_NOTICE_LINES, SUBSCRIPTION_NOTICE_TITLE } from "../src/legal/subscription-notice.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "public/legal");
mkdirSync(outDir, { recursive: true });

const terms = PUBLIC_TERMS.map((term) => [term.title, term.body]);

function page(title, body) {
  return `<!doctype html>
<html lang="he" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <style>
    @page { size: A4; margin: 18mm 16mm; }
    body { font-family: "Noto Serif Hebrew", "Frank Ruhl Libre", serif; color: #111; line-height: 1.65; font-size: 12.5pt; }
    h1 { font-size: 22pt; font-weight: 500; margin: 0 0 12px; }
    h2 { font-size: 15pt; font-weight: 500; margin: 18px 0 6px; }
    p, li { margin: 0 0 8px; }
    .notice { border: 2px solid #111; padding: 12px 14px; margin: 0 0 16px; font-weight: 700; }
    .summary { border: 1px solid #ccc; background: #f6f6f6; padding: 12px 14px; margin: 14px 0 18px; }
    .summary p:first-child { font-weight: 700; }
    ul { margin: 6px 0 0; padding-inline-start: 1.2em; }
  </style>
</head>
<body>
${body}
</body>
</html>`;
}

function printPdf(htmlPath, pdfPath) {
  const result = spawnSync("google-chrome", [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--user-data-dir=/tmp/visio-pdf-chrome",
    "--no-pdf-header-footer",
    `--print-to-pdf=${pdfPath}`,
    `file://${htmlPath}`,
  ], { encoding: "utf8", timeout: 30000 });
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || `chrome failed for ${pdfPath}`);
  }
}

const promoSource = readFileSync(join(root, "src/legal/promo-signature.md"), "utf8");
const noticeBox = `<aside class="notice"><p>${SUBSCRIPTION_NOTICE_TITLE}</p>${SUBSCRIPTION_NOTICE_LINES.map((line) => `<p>${line}</p>`).join("")}</aside>`;
const promoBody = `${noticeBox}\n${promoHtml(promoSource)}`;
const promoHtmlPath = "/tmp/promo-signature.html";
writeFileSync(promoHtmlPath, page("תקנון מבצע", promoBody));
printPdf(promoHtmlPath, join(outDir, "promo-signature.pdf"));

const termsBody = [
  "<h1>תקנון</h1>",
  noticeBox,
  `<p>${BUSINESS_LINE}</p>`,
  ...terms.map(([title, body]) => `<h2>${title}</h2><p>${body}</p>`),
].join("\n");
const termsHtmlPath = "/tmp/terms.html";
writeFileSync(termsHtmlPath, page("תקנון", termsBody));
printPdf(termsHtmlPath, join(outDir, "terms.pdf"));

console.log("wrote", join(outDir, "promo-signature.pdf"), join(outDir, "terms.pdf"));
