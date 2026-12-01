import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  MAX_MATH_CHARS,
  formatReadableMath,
  parseMarkdownBlocks,
  renderKatexSafe,
  tokenizeInline
} from "../src/utils/markdownMath.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC_DIR = path.resolve(__dirname, "../src");

function readSrc(relativePath) {
  return fs.readFileSync(path.join(SRC_DIR, relativePath), "utf8");
}

function collectText(tokens) {
  return tokens
    .map(token => {
      if (token.type === "text" || token.type === "code") return token.value;
      if (token.type === "linebreak") return "\n";
      if (token.type === "link") return token.label;
      if (token.type === "strong" || token.type === "em") {
        return collectText(token.children);
      }
      if (token.type === "math") {
        const html = renderKatexSafe(token.expr, token.displayMode);
        return html ?? formatReadableMath(token.expr, { displayMode: token.displayMode });
      }
      return "";
    })
    .join("");
}

test("multiline inline transport emission factor math parses and renders cleanly via KaTeX", () => {
  const input =
    "Using the petrol car factor, emissions are $0.18\\text{ kg CO}_2\\text{e/pkm}\n" +
    "\\times 10\\text{ km} = 1.8\\text{ kg CO}_2\\text{e}$ for the trip.";

  const blocks = parseMarkdownBlocks(input);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].type, "paragraph");

  const mathTokens = blocks[0].tokens.filter(t => t.type === "math");
  assert.equal(mathTokens.length, 1);
  assert.equal(mathTokens[0].displayMode, false);
  assert.match(mathTokens[0].expr, /0\.18\\text\{ kg CO\}_2\\text\{e\/pkm\}\n\\times 10/);

  const html = renderKatexSafe(mathTokens[0].expr, false);
  assert.ok(html && html.includes("katex"));
  assert.equal(html.includes("katex-error"), false);

  const plainParts = blocks[0].tokens
    .filter(t => t.type === "text")
    .map(t => t.value)
    .join("");
  assert.equal(plainParts.includes("\\text"), false);
  assert.equal(plainParts.includes("$"), false);
});

test("multiline inline math with leading newlines, inner parentheses, or minus continuation works", () => {
  const parenInput =
    "Net savings: \\( (0.18 - 0.04)\\text{ kg CO}_2\\text{e/pkm}\n" +
    "\\times 12\\text{ km} = 1.68\\text{ kg CO}_2\\text{e} \\).";
  const parenBlocks = parseMarkdownBlocks(parenInput);
  assert.equal(parenBlocks.length, 1);
  const parenMath = parenBlocks[0].tokens.find(t => t.type === "math");
  assert.ok(parenMath);
  assert.ok(renderKatexSafe(parenMath.expr, false));

  const newlineDelimInput =
    "Emission estimate: $\n0.18 \\text{ kg CO}_2\\text{e/km} \\times 10 \\text{ km}\n$";
  const nlBlocks = parseMarkdownBlocks(newlineDelimInput);
  assert.equal(nlBlocks.length, 1);
  const nlMath = nlBlocks[0].tokens.find(t => t.type === "math");
  assert.ok(nlMath);
  assert.ok(renderKatexSafe(nlMath.expr, false));

  const minusContinuation =
    "Net difference: $1.8 \\text{ kg CO}_2\\text{e}\n" +
    "- 0.4 \\text{ kg CO}_2\\text{e} = 1.4 \\text{ kg CO}_2\\text{e}$";
  const minusBlocks = parseMarkdownBlocks(minusContinuation);
  assert.equal(minusBlocks.length, 1);
  assert.equal(minusBlocks[0].type, "paragraph");
  const minusMath = minusBlocks[0].tokens.find(t => t.type === "math");
  assert.ok(minusMath);
  assert.ok(renderKatexSafe(minusMath.expr, false));

  const bracketWithArray = "Vector: \\[ [0.18,\n0.04] \\]";
  const bracketTokens = tokenizeInline(bracketWithArray);
  const bracketMath = bracketTokens.find(t => t.type === "math");
  assert.ok(bracketMath);
  assert.equal(bracketMath.displayMode, true);
  assert.ok(renderKatexSafe(bracketMath.expr, true));
});

test("multiline inline math inside lists and bold emphasis stays intact", () => {
  const listMarkdown =
    "- **Petrol Car:** $0.18\\text{ kg CO}_2\\text{e/pkm}\n" +
    "  \\times 10\\text{ km} = 1.8\\text{ kg CO}_2\\text{e}$\n" +
    "- **Metro Rail:** $0.04\\text{ kg CO}_2\\text{e/pkm}$";

  const ulBlocks = parseMarkdownBlocks(listMarkdown);
  assert.equal(ulBlocks.length, 1);
  assert.equal(ulBlocks[0].type, "ul");
  assert.equal(ulBlocks[0].items.length, 2);
  assert.ok(renderKatexSafe(ulBlocks[0].items[0].find(t => t.type === "math").expr, false));
  assert.ok(renderKatexSafe(ulBlocks[0].items[1].find(t => t.type === "math").expr, false));

  const olMarkdown =
    "1. **Baseline:** $0.18\\text{ kg CO}_2\\text{e/pkm}\n" +
    "   \\times 10\\text{ km} = 1.8\\text{ kg CO}_2\\text{e}$\n" +
    "2. **Savings:** $1.4\\text{ kg CO}_2\\text{e}$";
  const olBlocks = parseMarkdownBlocks(olMarkdown);
  assert.equal(olBlocks.length, 1);
  assert.equal(olBlocks[0].type, "ol");
  assert.equal(olBlocks[0].items.length, 2);
  assert.ok(renderKatexSafe(olBlocks[0].items[0].tokens.find(t => t.type === "math").expr, false));

  const boldMath =
    "**Estimated savings: $10\\text{ km} \\times (0.18 - 0.04)\n= 1.4\\text{ kg CO}_2\\text{e}$**";
  const boldTokens = tokenizeInline(boldMath);
  assert.equal(boldTokens[0].type, "strong");
  const innerMath = boldTokens[0].children.find(t => t.type === "math");
  assert.ok(innerMath);
  assert.ok(renderKatexSafe(innerMath.expr, false));
});

test("malformed equations and unclosed math delimiters degrade into readable text", () => {
  // Invalid KaTeX inside delimiters returns null from renderKatexSafe and formats cleanly
  assert.equal(renderKatexSafe("\\frac{1}{2", false), null);
  assert.equal(formatReadableMath("\\frac{1}{2"), "1 / 2");

  assert.equal(renderKatexSafe("\\text{0.18 kg CO_2e/km}", false), null);
  assert.equal(formatReadableMath("\\text{0.18 kg CO_2e/km}"), "0.18 kg CO₂e/km");

  assert.equal(
    renderKatexSafe("\\unknowncmd{10} \\times 0.18\\text{ kg CO}_2\\text{e}", false),
    null
  );
  assert.equal(
    formatReadableMath("\\unknowncmd{10} \\times 0.18\\text{ kg CO}_2\\text{e}"),
    "10 × 0.18 kg CO₂e"
  );

  assert.equal(renderKatexSafe("\\left( 0.18 - 0.04", false), null);
  assert.equal(formatReadableMath("\\left( 0.18 - 0.04"), "( 0.18 - 0.04");

  // Unclosed $ before LaTeX degrades without breaking subsequent valid math
  const unclosedMixed =
    "Petrol car emits $0.18\\text{ kg CO}_2\\text{e/km} and bus emits $0.08\\text{ kg CO}_2\\text{e/km}$.";
  const mixedTokens = tokenizeInline(unclosedMixed);
  const plainMixedText = mixedTokens
    .filter(t => t.type === "text")
    .map(t => t.value)
    .join("");
  assert.equal(plainMixedText.includes("\\text"), false);
  assert.equal(plainMixedText.includes("$"), false);
  assert.match(plainMixedText, /0\.18 kg CO₂e\/km/);
  const validMixedMath = mixedTokens.find(t => t.type === "math");
  assert.ok(validMixedMath && validMixedMath.expr.includes("0.08"));
  assert.ok(renderKatexSafe(validMixedMath.expr, false));

  // Unclosed \( ... degrades cleanly
  const unclosedParen =
    "Formula: \\( 10\\text{ km} \\times 0.18\\text{ kg CO}_2\\text{e/km}\n= 1.8\\text{ kg CO}_2\\text{e}";
  const parenRendered = collectText(tokenizeInline(unclosedParen));
  assert.equal(parenRendered.includes("\\("), false);
  assert.equal(parenRendered.includes("\\text"), false);
  assert.match(parenRendered, /10 km × 0\.18 kg CO₂e\/km/);

  // Unclosed $$ block must NOT swallow following heading/paragraph
  const unclosedBlock =
    "$$\\text{Total} = 10 \\times 0.18\n\n## Next Advice\n\nTake the metro today.";
  const blocks = parseMarkdownBlocks(unclosedBlock);
  assert.equal(blocks.length, 3);
  assert.equal(blocks[0].type, "paragraph");
  assert.equal(blocks[1].type, "heading");
  assert.equal(blocks[2].type, "paragraph");
  const firstPara = collectText(blocks[0].tokens);
  assert.equal(firstPara.includes("$$"), false);
  assert.equal(firstPara.includes("\\text"), false);
  assert.match(firstPara, /Total = 10 × 0\.18/);
});

test("currency amounts, Windows paths, and code spans are preserved without false math parsing", () => {
  const currencyTokens = tokenizeInline("Tickets cost $50\nand passes cost $20.");
  assert.equal(currencyTokens.some(t => t.type === "math"), false);
  assert.equal(collectText(currencyTokens), "Tickets cost $50\nand passes cost $20.");

  const codeAndPath =
    "Save `\\text{kg CO}_2` or inspect C:\\Users\\airwise\\data.json for logs.";
  const codeTokens = tokenizeInline(codeAndPath);
  assert.equal(codeTokens.find(t => t.type === "code").value, "\\text{kg CO}_2");
  assert.match(collectText(codeTokens), /C:\\Users\\airwise\\data\.json/);
});

test("KaTeX security restrictions and XSS protections remain enforced", () => {
  // Untrusted KaTeX commands are rejected and fall back safely without executable URLs
  assert.equal(renderKatexSafe("\\href{javascript:alert(1)}{click}", false), null);
  assert.equal(formatReadableMath("\\href{javascript:alert(1)}{click}"), "click");
  assert.equal(renderKatexSafe("\\htmlClass{evil}{x}", false), null);
  assert.equal(renderKatexSafe("\\includegraphics{https://evil.test/x.png}", false), null);

  // Oversized math expression is rejected by renderKatexSafe and bounded in fallback
  const oversized = `0.18 + ${"1 + ".repeat(400)}0`;
  assert.ok(oversized.length > MAX_MATH_CHARS);
  assert.equal(renderKatexSafe(oversized, false), null);
  assert.ok(formatReadableMath(oversized).length <= MAX_MATH_CHARS + 10);

  // Malicious markdown links and raw HTML tags remain inert
  const xssTokens = tokenizeInline(
    "[Click](javascript:alert(1)) <script>alert(1)</script>"
  );
  assert.equal(xssTokens.some(t => t.type === "link"), false);
  assert.match(collectText(xssTokens), /Click <script>alert\(1\)<\/script>/);
});

test("Bengali and Hindi math expressions and malformed fallbacks render cleanly", () => {
  const bnMultiline =
    "যাতায়াতে নির্গমন: $0.18 \\text{ কেজি CO}_2\\text{e/কিমি}\n\\times 10 \\text{ কিমি} = 1.8 \\text{ কেজি CO}_2\\text{e}$।";
  const bnBlocks = parseMarkdownBlocks(bnMultiline);
  assert.equal(bnBlocks.length, 1);
  const bnMath = bnBlocks[0].tokens.find(t => t.type === "math");
  assert.ok(bnMath);
  assert.ok(renderKatexSafe(bnMath.expr, false));

  const hiMultiline =
    "परिवहन उत्सर्जन: \\( 0.18 \\text{ किग्रा CO}_2\\text{e/किमी}\n\\times 10 \\text{ किमी} = 1.8 \\text{ किग्रा CO}_2\\text{e} \\)।";
  const hiBlocks = parseMarkdownBlocks(hiMultiline);
  assert.equal(hiBlocks.length, 1);
  const hiMath = hiBlocks[0].tokens.find(t => t.type === "math");
  assert.ok(hiMath);
  assert.ok(renderKatexSafe(hiMath.expr, false));

  // Malformed Bengali and Hindi equations degrade into readable text
  assert.equal(
    formatReadableMath("\\frac{1.8}{\\text{কেজি CO_2e}"),
    "1.8 / (কেজি CO₂e)"
  );
  assert.equal(
    formatReadableMath("\\text{किग्रा CO_2e} \\times \\badcmd{10}"),
    "किग्रा CO₂e × 10"
  );
});

test("walking and cycling emission factor multiline outputs render cleanly without raw LaTeX", () => {
  const ecoReply =
    "Illustrative transport comparison for a $10\\text{ km}$ commute:\n\n" +
    "- **Walking:** $10\\text{ km} \\times 0\\text{ kg CO}_2\\text{e/pkm}\n" +
    "  = 0\\text{ kg CO}_2\\text{e}$ (saves $1.8\\text{ kg CO}_2\\text{e}$ vs petrol car)\n" +
    "- **Cycling:** \\( 10\\text{ km} \\times (0.18 - 0)\\text{ kg CO}_2\\text{e/pkm}\n" +
    "  = 1.8\\text{ kg CO}_2\\text{e} \\text{ saved} \\)";

  const blocks = parseMarkdownBlocks(ecoReply);
  assert.equal(blocks.length, 2);
  assert.equal(blocks[1].type, "ul");
  assert.equal(blocks[1].items.length, 2);

  for (const itemTokens of blocks[1].items) {
    const mathTokens = itemTokens.filter(t => t.type === "math");
    assert.ok(mathTokens.length >= 1);
    for (const m of mathTokens) {
      const html = renderKatexSafe(m.expr, m.displayMode);
      assert.ok(html && html.includes("katex"));
      assert.equal(html.includes("katex-error"), false);
    }
    const plain = itemTokens
      .filter(t => t.type === "text")
      .map(t => t.value)
      .join("");
    assert.equal(plain.includes("\\text"), false);
    assert.equal(plain.includes("\\times"), false);
  }

  // Malformed walking/cycling fallback degrades cleanly
  assert.equal(
    formatReadableMath("\\text{Walking}: 10 \\times (0.18 - 0 = \\frac{1.8}{1"),
    "Walking: 10 × (0.18 - 0 = 1.8 / 1"
  );
});

test("SafeMarkdown component and CSS preserve fallback rendering, 320px header, and responsive wrapping", () => {
  const jsx = readSrc("components/assistant/SafeMarkdown.jsx");
  const headerJsx = readSrc("components/assistant/ChatHeader.jsx");
  const css = readSrc("styles/assistant.css");

  assert.match(jsx, /renderKatexSafe/);
  assert.match(jsx, /formatReadableMath/);
  assert.match(jsx, /parseMarkdownBlocks/);
  assert.match(jsx, /className="md-math-fallback"/);
  assert.match(jsx, /className="md-math-block md-math-fallback"/);

  assert.match(headerJsx, /title=\{modeLabel\}/);
  assert.match(headerJsx, /aria-label=\{`AI mode: \$\{modeLabel\}`\}/);

  assert.match(css, /\.md-content\s*\{[\s\S]*overflow-wrap:\s*anywhere/);
  assert.match(css, /\.md-math-inline\s*\{[\s\S]*max-width:\s*100%/);
  assert.match(css, /\.md-math-fallback\s*\{[\s\S]*overflow-wrap:\s*anywhere/);
  assert.match(css, /\.md-math-block\s*\{[\s\S]*overflow-x:\s*auto/);
  assert.match(css, /@media \(max-width: 480px\)[\s\S]*"subtitle subtitle subtitle"/);
});
