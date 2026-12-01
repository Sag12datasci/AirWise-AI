import katex from "katex";
import { isSafeKatexMarkup, sanitizeMarkdownUrl } from "./markdownSafety.js";

export const MAX_MARKDOWN_CHARS = 20000;
export const MAX_MATH_CHARS = 1000;

// Distinct sentinel color so KaTeX trust/color errors never pass as normal styling
const KATEX_ERROR_SENTINEL = "#cc0001";

const SUBSCRIPT_DIGITS = {
  "0": "₀",
  "1": "₁",
  "2": "₂",
  "3": "₃",
  "4": "₄",
  "5": "₅",
  "6": "₆",
  "7": "₇",
  "8": "₈",
  "9": "₉"
};

const SUPERSCRIPT_DIGITS = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹"
};

const LATEX_SYMBOL_REPLACEMENTS = [
  [/\\times(?![a-zA-Z])/g, "×"],
  [/\\cdot(?![a-zA-Z])/g, "·"],
  [/\\div(?![a-zA-Z])/g, "÷"],
  [/\\pm(?![a-zA-Z])/g, "±"],
  [/\\mp(?![a-zA-Z])/g, "∓"],
  [/\\approx(?![a-zA-Z])/g, "≈"],
  [/\\simeq(?![a-zA-Z])/g, "≃"],
  [/\\sim(?![a-zA-Z])/g, "~"],
  [/\\equiv(?![a-zA-Z])/g, "≡"],
  [/\\leq(?![a-zA-Z])/g, "≤"],
  [/\\le(?![a-zA-Z])/g, "≤"],
  [/\\geq(?![a-zA-Z])/g, "≥"],
  [/\\ge(?![a-zA-Z])/g, "≥"],
  [/\\neq(?![a-zA-Z])/g, "≠"],
  [/\\ne(?![a-zA-Z])/g, "≠"],
  [/\\ll(?![a-zA-Z])/g, "≪"],
  [/\\gg(?![a-zA-Z])/g, "≫"],
  [/\\implies(?![a-zA-Z])/g, "→"],
  [/\\rightarrow(?![a-zA-Z])/g, "→"],
  [/\\to(?![a-zA-Z])/g, "→"],
  [/\\leftarrow(?![a-zA-Z])/g, "←"],
  [/\\leftrightarrow(?![a-zA-Z])/g, "↔"],
  [/\\iff(?![a-zA-Z])/g, "↔"],
  [/\\infty(?![a-zA-Z])/g, "∞"],
  [/\\degree(?![a-zA-Z])/g, "°"],
  [/\\circ(?![a-zA-Z])/g, "°"],
  [/\\mu(?![a-zA-Z])/g, "μ"],
  [/\\Delta(?![a-zA-Z])/g, "Δ"],
  [/\\delta(?![a-zA-Z])/g, "δ"],
  [/\\alpha(?![a-zA-Z])/g, "α"],
  [/\\beta(?![a-zA-Z])/g, "β"],
  [/\\gamma(?![a-zA-Z])/g, "γ"],
  [/\\theta(?![a-zA-Z])/g, "θ"],
  [/\\lambda(?![a-zA-Z])/g, "λ"],
  [/\\sigma(?![a-zA-Z])/g, "σ"],
  [/\\pi(?![a-zA-Z])/g, "π"],
  [/\\rho(?![a-zA-Z])/g, "ρ"],
  [/\\phi(?![a-zA-Z])/g, "φ"],
  [/\\omega(?![a-zA-Z])/g, "ω"],
  [/\\Omega(?![a-zA-Z])/g, "Ω"],
  [/\\sum(?![a-zA-Z])/g, "∑"],
  [/\\prod(?![a-zA-Z])/g, "∏"],
  [/\\int(?![a-zA-Z])/g, "∫"],
  [/\\partial(?![a-zA-Z])/g, "∂"],
  [/\\nabla(?![a-zA-Z])/g, "∇"],
  [/\\notin(?![a-zA-Z])/g, "∉"],
  [/\\in(?![a-zA-Z])/g, "∈"],
  [/\\subset(?![a-zA-Z])/g, "⊂"],
  [/\\cup(?![a-zA-Z])/g, "∪"],
  [/\\cap(?![a-zA-Z])/g, "∩"],
  [/\\therefore(?![a-zA-Z])/g, "∴"],
  [/\\because(?![a-zA-Z])/g, "∵"],
  [/\\(?:ldots|cdots|dots)(?![a-zA-Z])/g, "..."],
  [/\\(?:qquad|quad)(?![a-zA-Z])/g, " "],
  [/\\[,;: ]/g, " "],
  [/\\!/g, ""]
];

const TEXT_WRAPPER_COMMANDS = new Set([
  "text",
  "textrm",
  "textit",
  "textbf",
  "textsf",
  "texttt",
  "mathrm",
  "mathbf",
  "mathit",
  "mathsf",
  "mathtt",
  "mathcal",
  "mathbb",
  "operatorname",
  "mbox",
  "boldsymbol",
  "ce",
  "pu",
  "overline",
  "underline",
  "overbrace",
  "underbrace",
  "bar",
  "hat",
  "vec",
  "tilde",
  "dot",
  "ddot"
]);

const KNOWN_PROSE_LATEX_RE =
  /\\(?:text|textrm|textit|textbf|mathrm|mathbf|operatorname|mbox|ce|frac|dfrac|tfrac|cfrac|sqrt|times|cdot|div|pm|mp|approx|simeq|equiv|leq?|geq?|neq?|rightarrow|to|leftarrow|leftrightarrow|left|right|mu|Delta|delta|alpha|beta|gamma|theta|lambda|sigma|pi|omega|Omega|sum|prod|int|degree|circ|quad|qquad|begin|end)(?![a-zA-Z])|\\[%$&_{}]/;

const MATH_OR_LATEX_HINT_RE =
  /\\(?:[a-zA-Z]+|[%$&_{}[\]()])|(?:CO|NO|SO|PM|O|H|[a-zA-Z0-9])_(?:\d|\{[0-9.]+\})|\^(?:\d|\{[^}]+\}|\\circ)|[=×÷±≈≤≥≠]/;

function isEscaped(str, index) {
  let backslashes = 0;
  let k = index - 1;
  while (k >= 0 && str[k] === "\\") {
    backslashes += 1;
    k -= 1;
  }
  return backslashes % 2 === 1;
}

function readBraceGroup(str, startIdx, { allowSingleChar = false } = {}) {
  let idx = startIdx;
  while (idx < str.length && (str[idx] === " " || str[idx] === "\t")) {
    idx += 1;
  }
  if (idx >= str.length) return null;
  if (str[idx] !== "{") {
    if (!allowSingleChar) return null;
    return { content: str[idx], nextIndex: idx + 1 };
  }

  let depth = 0;
  let k = idx;
  while (k < str.length) {
    if (str[k] === "\\" && k + 1 < str.length) {
      k += 2;
      continue;
    }
    if (str[k] === "{") {
      depth += 1;
    } else if (str[k] === "}") {
      depth -= 1;
      if (depth === 0) {
        return { content: str.slice(idx + 1, k), nextIndex: k + 1 };
      }
    }
    k += 1;
  }

  // Unclosed brace in malformed math: recover inner content cleanly
  return { content: str.slice(idx + 1), nextIndex: str.length };
}

function readOptionalBracketGroup(str, startIdx) {
  let idx = startIdx;
  while (idx < str.length && (str[idx] === " " || str[idx] === "\t")) {
    idx += 1;
  }
  if (idx >= str.length || str[idx] !== "[") return null;

  let k = idx + 1;
  while (k < str.length) {
    if (str[k] === "\\" && k + 1 < str.length) {
      k += 2;
      continue;
    }
    if (str[k] === "]") {
      return { content: str.slice(idx + 1, k), nextIndex: k + 1 };
    }
    k += 1;
  }
  return null;
}

function expandStructuredLatexCommands(str, depth, allowUnknownBraceStrip) {
  let out = "";
  let i = 0;

  while (i < str.length) {
    if (str[i] === "\\") {
      const cmdMatch = /^\\([a-zA-Z]+\*?)/.exec(str.slice(i));
      if (cmdMatch) {
        const cmdName = cmdMatch[1];
        const afterCmd = i + cmdMatch[0].length;

        if (cmdName === "frac" || cmdName === "dfrac" || cmdName === "tfrac" || cmdName === "cfrac") {
          const numGroup = readBraceGroup(str, afterCmd, { allowSingleChar: true });
          if (numGroup) {
            const denGroup = readBraceGroup(str, numGroup.nextIndex, { allowSingleChar: true });
            const num = formatReadableMathInternal(numGroup.content, depth + 1, allowUnknownBraceStrip).trim();
            const den = denGroup
              ? formatReadableMathInternal(denGroup.content, depth + 1, allowUnknownBraceStrip).trim()
              : "";
            const wrappedNum = /[+\-\s]/.test(num) && !/^\([^()]+\)$/.test(num) ? `(${num})` : num;
            const wrappedDen = /[+\-\s]/.test(den) && !/^\([^()]+\)$/.test(den) ? `(${den})` : den;
            out += den ? `${wrappedNum} / ${wrappedDen}` : `${wrappedNum} /`;
            i = denGroup ? denGroup.nextIndex : numGroup.nextIndex;
            continue;
          }
        }

        if (cmdName === "sqrt") {
          const optRoot = readOptionalBracketGroup(str, afterCmd);
          const rootTargetIdx = optRoot ? optRoot.nextIndex : afterCmd;
          const radGroup = readBraceGroup(str, rootTargetIdx, { allowSingleChar: true });
          if (radGroup) {
            const inner = formatReadableMathInternal(radGroup.content, depth + 1, allowUnknownBraceStrip).trim();
            const prefix = optRoot ? `${formatReadableMathInternal(optRoot.content, depth + 1, allowUnknownBraceStrip).trim()}√` : "√";
            out += inner.length === 1 ? `${prefix}${inner}` : `${prefix}(${inner})`;
            i = radGroup.nextIndex;
            continue;
          }
        }

        if (cmdName === "href") {
          const urlGroup = readBraceGroup(str, afterCmd);
          if (urlGroup) {
            const labelGroup = readBraceGroup(str, urlGroup.nextIndex);
            if (labelGroup) {
              out += formatReadableMathInternal(labelGroup.content, depth + 1, allowUnknownBraceStrip);
              i = labelGroup.nextIndex;
              continue;
            }
          }
        }

        if (TEXT_WRAPPER_COMMANDS.has(cmdName)) {
          const grp = readBraceGroup(str, afterCmd);
          if (grp) {
            out += formatReadableMathInternal(grp.content, depth + 1, allowUnknownBraceStrip);
            i = grp.nextIndex;
            continue;
          }
          if (allowUnknownBraceStrip) {
            i = afterCmd;
            continue;
          }
        }
      }
    }

    out += str[i];
    i += 1;
  }

  return out;
}

function toSubscriptDigits(digits) {
  let out = "";
  for (const ch of digits) {
    out += SUBSCRIPT_DIGITS[ch] || ch;
  }
  return out;
}

function toSuperscriptDigits(digits) {
  let out = "";
  for (const ch of digits) {
    out += SUPERSCRIPT_DIGITS[ch] || ch;
  }
  return out;
}

function formatReadableMathInternal(raw, depth, allowUnknownCommands) {
  if (typeof raw !== "string" || !raw) return "";
  if (depth > 8) return raw;

  let text = raw.replace(/\r\n/g, "\n");

  // Strip environment wrappers and alignment markers
  text = text.replace(/\\(?:begin|end)\{[^}]*\}(?:\[[^\]]*\])?(?:\{[^}]*\})?/g, " ");
  text = text.replace(/\\\\(?:\[[^\]]*\])?/g, "\n");
  text = text.replace(/(?<!\\)&/g, " ");

  // Strip sizing prefixes while keeping delimiter glyphs
  text = text.replace(/\\(?:left|right)\s*([()[\]|.])/g, (_, delim) => (delim === "." ? "" : delim));
  text = text.replace(/\\(?:left|right)\s*\\([{}])/g, "$1");
  text = text.replace(/\\(?:left|right)(?![a-zA-Z])/g, "");

  // Protect escaped literal braces before stripping grouping braces
  const OPEN_BRACE_TOKEN = "\uE000";
  const CLOSE_BRACE_TOKEN = "\uE001";
  text = text.replace(/\\\{/g, OPEN_BRACE_TOKEN).replace(/\\\}/g, CLOSE_BRACE_TOKEN);

  text = expandStructuredLatexCommands(text, depth, allowUnknownCommands);

  for (const [pattern, replacement] of LATEX_SYMBOL_REPLACEMENTS) {
    text = text.replace(pattern, replacement);
  }

  // Escaped literals
  text = text
    .replace(/\\%/g, "%")
    .replace(/\\\$/g, "$")
    .replace(/\\&/g, "&")
    .replace(/\\_/g, "_")
    .replace(/\\#/g, "#");

  // Degrees, superscripts, subscripts
  text = text.replace(/\^\s*\{\s*°\s*\}|\^\s*°/g, "°");
  text = text.replace(/\^\s*\{(\d+)\}/g, (_, d) => toSuperscriptDigits(d));
  text = text.replace(/\^(\d)/g, (_, d) => toSuperscriptDigits(d));
  text = text.replace(/\^\{([^{}]+)\}/g, "^$1");

  text = text.replace(/_\s*\{(\d+)\}/g, (_, d) => toSubscriptDigits(d));
  text = text.replace(/_(\d)/g, (_, d) => toSubscriptDigits(d));
  text = text.replace(/_\{([^{}]+)\}/g, "$1");

  if (allowUnknownCommands) {
    text = text.replace(/\\[a-zA-Z]+\*?(?![a-zA-Z])/g, "");
    text = text.replace(/[{}]/g, "");
  }

  text = text.replaceAll(OPEN_BRACE_TOKEN, "{").replaceAll(CLOSE_BRACE_TOKEN, "}");
  return text;
}

/**
 * Convert malformed, oversized, or unclosed LaTeX equations into clean,
 * human-readable plain text without exposing raw LaTeX control sequences.
 */
export function formatReadableMath(expr, { displayMode = false, preserveNewlines = false } = {}) {
  if (typeof expr !== "string") return "";

  const truncated =
    expr.length > MAX_MATH_CHARS ? `${expr.slice(0, MAX_MATH_CHARS)}...` : expr;

  let stripped = truncated.trim();
  if (
    (stripped.startsWith("$$") && stripped.endsWith("$$") && stripped.length > 4) ||
    (stripped.startsWith("\\[") && stripped.endsWith("\\]") && stripped.length > 4) ||
    (stripped.startsWith("\\(") && stripped.endsWith("\\)") && stripped.length > 4)
  ) {
    stripped = stripped.slice(2, -2);
  } else if (stripped.startsWith("$") && stripped.endsWith("$") && stripped.length > 2) {
    stripped = stripped.slice(1, -1);
  }

  const formatted = formatReadableMathInternal(stripped, 0, true);

  if (displayMode || preserveNewlines) {
    return formatted
      .split("\n")
      .map(line => line.replace(/[ \t]+/g, " ").trim())
      .filter((line, idx, arr) => line !== "" || (idx > 0 && idx < arr.length - 1))
      .join("\n")
      .trim();
  }

  return formatted.replace(/\s+/g, " ").trim();
}

/**
 * Clean recognizable stray LaTeX commands in prose outside code spans,
 * leaving normal text, Windows paths, currency amounts, and Bengali/Hindi intact.
 */
export function formatStrayLatexInProse(text) {
  if (typeof text !== "string" || !text) return "";
  if (!text.includes("\\") || !KNOWN_PROSE_LATEX_RE.test(text)) {
    return text;
  }

  const formatted = formatReadableMathInternal(text, 0, false);
  return formatted.replace(/[ \t]{2,}/g, " ");
}

/**
 * Render an isolated LaTeX math expression via KaTeX with unsafe trust disabled.
 * Returns null on syntax errors, untrusted commands, oversized input, or unsafe markup.
 */
export function renderKatexSafe(expr, displayMode = false) {
  if (typeof expr !== "string" || !expr.trim() || expr.length > MAX_MATH_CHARS) {
    return null;
  }
  try {
    const rendered = katex.renderToString(expr, {
      displayMode,
      throwOnError: true,
      strict: false,
      trust: false,
      maxExpand: 200,
      maxSize: 10,
      errorColor: KATEX_ERROR_SENTINEL,
      output: "htmlAndMathml"
    });
    if (
      !isSafeKatexMarkup(rendered) ||
      rendered.includes("katex-error") ||
      rendered.includes(KATEX_ERROR_SENTINEL)
    ) {
      return null;
    }
    return rendered;
  } catch {
    return null;
  }
}

function findUnescapedDelimiter(text, startIdx, delim) {
  let k = startIdx;
  while (k <= text.length - delim.length) {
    if (text[k] === "\\" && !delim.startsWith("\\")) {
      k += 2;
      continue;
    }
    if (text.startsWith(delim, k) && !isEscaped(text, k)) {
      return k;
    }
    k += 1;
  }
  return -1;
}

function findClosingDollar(text, openIdx) {
  let k = openIdx + 1;
  while (k < text.length) {
    if (text[k] === "\\") {
      k += 2;
      continue;
    }
    if (text[k] === "$") {
      // Do not cross an adjacent $$ or a $digit (currency or start of next number)
      if (text[k + 1] === "$") return -1;
      if (/\d/.test(text[k + 1] || "")) return -1;

      const inner = text.slice(openIdx + 1, k);
      if (!inner.trim()) return -1;

      const hasMathHint = MATH_OR_LATEX_HINT_RE.test(inner);
      const opensWithHorizSpace = inner[0] === " " || inner[0] === "\t";
      const closesWithHorizSpace =
        inner[inner.length - 1] === " " || inner[inner.length - 1] === "\t";
      const opensWithNewline = inner[0] === "\n";

      if (opensWithHorizSpace && !hasMathHint) return -1;
      if (closesWithHorizSpace && !hasMathHint && !opensWithNewline) return -1;
      if (inner.includes("\n") && /^\d/.test(inner.trim()) && !hasMathHint) {
        return -1;
      }

      return k;
    }
    k += 1;
  }
  return -1;
}

function findNextUnescapedDollar(text, startIdx) {
  let k = startIdx;
  while (k < text.length) {
    if (text[k] === "\\") {
      k += 2;
      continue;
    }
    if (text[k] === "$") {
      return k;
    }
    k += 1;
  }
  return -1;
}

function findClosingEmphasis(text, startIdx, delim) {
  const isDouble = delim.length === 2;
  let k = startIdx;

  while (k <= text.length - delim.length) {
    if (text[k] === "\\") {
      k += 2;
      continue;
    }
    // Skip inline code spans so delimiters inside code don't close emphasis
    if (text[k] === "`") {
      const codeEnd = text.indexOf("`", k + 1);
      if (codeEnd !== -1 && !text.slice(k + 1, codeEnd).includes("\n")) {
        k = codeEnd + 1;
        continue;
      }
    }
    // Skip inline math spans so '*' or '\n' inside math doesn't break emphasis
    if (text.startsWith("$$", k) && !isEscaped(text, k)) {
      const end = findUnescapedDelimiter(text, k + 2, "$$");
      if (end !== -1) {
        k = end + 2;
        continue;
      }
    }
    if (text.startsWith("\\(", k) && !isEscaped(text, k)) {
      const end = findUnescapedDelimiter(text, k + 2, "\\)");
      if (end !== -1) {
        k = end + 2;
        continue;
      }
    }
    if (text[k] === "$" && !isEscaped(text, k) && text[k + 1] !== "$") {
      const end = findClosingDollar(text, k);
      if (end !== -1) {
        k = end + 1;
        continue;
      }
    }

    if (text[k] === "\n" && !isDouble) {
      return -1;
    }

    if (isDouble) {
      if (text.startsWith(delim, k) && !isEscaped(text, k)) {
        return k;
      }
    } else if (text[k] === delim && text[k + 1] !== delim && !isEscaped(text, k)) {
      if (delim === "_") {
        const prev = text[k - 1] || "";
        const next = text[k + 1] || "";
        if (!/\s/.test(prev) && (!next || /[\s.,;:!?)\u0964\u0965]/.test(next))) {
          return k;
        }
      } else {
        return k;
      }
    }
    k += 1;
  }

  return -1;
}

function pushPlainTextTokens(tokens, rawPlain) {
  if (!rawPlain) return;
  const cleaned = formatStrayLatexInProse(rawPlain);
  const segments = cleaned.split("\n");
  for (let idx = 0; idx < segments.length; idx += 1) {
    if (idx > 0) {
      tokens.push({ type: "linebreak" });
    }
    if (segments[idx]) {
      tokens.push({ type: "text", value: segments[idx] });
    }
  }
}

/**
 * Tokenize inline Markdown + math safely in precedence order:
 * 1) Inline code (`...`)
 * 2) Display/inline LaTeX ($$...$$, \[...\], \(...\), $...$) including multiline spans
 * 3) Links ([label](url))
 * 4) Bold (**...**, __...__) and Italic (*...*, word-bounded _..._)
 * Unclosed or malformed LaTeX degrades into readable plain text.
 */
export function tokenizeInline(text) {
  if (!text) return [];

  const tokens = [];
  let plainBuffer = "";
  let i = 0;

  const flushPlain = () => {
    if (plainBuffer) {
      pushPlainTextTokens(tokens, plainBuffer);
      plainBuffer = "";
    }
  };

  while (i < text.length) {
    // 1. Inline code (`...`) on a single line
    if (text[i] === "`" && !isEscaped(text, i)) {
      const nlIdx = text.indexOf("\n", i + 1);
      const codeEnd = text.indexOf("`", i + 1);
      if (codeEnd > i + 1 && (nlIdx === -1 || codeEnd < nlIdx)) {
        flushPlain();
        tokens.push({ type: "code", value: text.slice(i + 1, codeEnd) });
        i = codeEnd + 1;
        continue;
      }
    }

    // 2a. Display math inline ($$...$$)
    if (text.startsWith("$$", i) && !isEscaped(text, i)) {
      const closeIdx = findUnescapedDelimiter(text, i + 2, "$$");
      if (closeIdx !== -1) {
        const expr = text.slice(i + 2, closeIdx).trim();
        if (expr) {
          flushPlain();
          tokens.push({ type: "math", expr, displayMode: true });
          i = closeIdx + 2;
          continue;
        }
      } else {
        // Unclosed $$: degrade remainder cleanly rather than showing raw LaTeX
        flushPlain();
        const degraded = formatReadableMath(text.slice(i + 2), { preserveNewlines: true });
        if (degraded) {
          pushPlainTextTokens(tokens, degraded);
        }
        i = text.length;
        continue;
      }
    }

    // 2b. Bracket display math (\[...\])
    if (text.startsWith("\\[", i) && !isEscaped(text, i)) {
      const closeIdx = findUnescapedDelimiter(text, i + 2, "\\]");
      if (closeIdx !== -1) {
        const expr = text.slice(i + 2, closeIdx).trim();
        if (expr) {
          flushPlain();
          tokens.push({ type: "math", expr, displayMode: true });
          i = closeIdx + 2;
          continue;
        }
      } else {
        flushPlain();
        const degraded = formatReadableMath(text.slice(i + 2), { preserveNewlines: true });
        if (degraded) {
          pushPlainTextTokens(tokens, degraded);
        }
        i = text.length;
        continue;
      }
    }

    // 2c. Paren inline math (\(...\)) — supports multiline & inner parentheses
    if (text.startsWith("\\(", i) && !isEscaped(text, i)) {
      const closeIdx = findUnescapedDelimiter(text, i + 2, "\\)");
      if (closeIdx !== -1) {
        const expr = text.slice(i + 2, closeIdx).trim();
        if (expr) {
          flushPlain();
          tokens.push({ type: "math", expr, displayMode: false });
          i = closeIdx + 2;
          continue;
        }
      } else {
        flushPlain();
        const degraded = formatReadableMath(text.slice(i + 2), { preserveNewlines: true });
        if (degraded) {
          pushPlainTextTokens(tokens, degraded);
        }
        i = text.length;
        continue;
      }
    }

    // 2d. Dollar inline math ($...$) — supports multiline spans
    if (text[i] === "$" && !isEscaped(text, i) && text[i + 1] !== "$") {
      const closeIdx = findClosingDollar(text, i);
      if (closeIdx !== -1) {
        const expr = text.slice(i + 1, closeIdx).trim();
        if (expr) {
          flushPlain();
          tokens.push({ type: "math", expr, displayMode: false });
          i = closeIdx + 1;
          continue;
        }
      } else {
        // Unclosed $: if followed by LaTeX/math syntax before any next '$', degrade cleanly
        const nextDollar = findNextUnescapedDollar(text, i + 1);
        const sliceEnd = nextDollar !== -1 ? nextDollar : text.length;
        const tail = text.slice(i + 1, sliceEnd);
        if (MATH_OR_LATEX_HINT_RE.test(tail)) {
          flushPlain();
          const degraded = formatReadableMath(tail, { preserveNewlines: true });
          if (degraded) {
            pushPlainTextTokens(tokens, degraded);
          }
          i = sliceEnd;
          continue;
        }
      }
    }

    // 3. Markdown link [label](url) — supports balanced parentheses in URLs
    if (text[i] === "[" && !isEscaped(text, i)) {
      const linkMatch =
        /^\[([^\]\n]{1,160})\]\(((?:[^()\n]|\([^)\n]*\)){1,1000})\)/.exec(
          text.slice(i)
        );
      if (linkMatch && linkMatch[2].length <= 1000) {
        flushPlain();
        const safeHref = sanitizeMarkdownUrl(linkMatch[2]);
        if (safeHref) {
          tokens.push({ type: "link", label: linkMatch[1], href: safeHref });
        } else {
          pushPlainTextTokens(tokens, linkMatch[1]);
        }
        i += linkMatch[0].length;
        continue;
      }
    }

    // 4a. Bold (**...** or __...__)
    if ((text.startsWith("**", i) || text.startsWith("__", i)) && !isEscaped(text, i)) {
      const delim = text.slice(i, i + 2);
      const closeIdx = findClosingEmphasis(text, i + 2, delim);
      if (closeIdx > i + 2) {
        const inner = text.slice(i + 2, closeIdx);
        if (inner.trim()) {
          flushPlain();
          tokens.push({ type: "strong", children: tokenizeInline(inner) });
          i = closeIdx + 2;
          continue;
        }
      }
    }

    // 4b. Italic (*...* or word-bounded _..._)
    if (text[i] === "*" && text[i + 1] !== "*" && !isEscaped(text, i)) {
      const closeIdx = findClosingEmphasis(text, i + 1, "*");
      if (closeIdx > i + 1) {
        const inner = text.slice(i + 1, closeIdx);
        if (inner.trim()) {
          flushPlain();
          tokens.push({ type: "em", children: tokenizeInline(inner) });
          i = closeIdx + 1;
          continue;
        }
      }
    }

    if (text[i] === "_" && text[i + 1] !== "_" && !isEscaped(text, i)) {
      const prev = text[i - 1] || "";
      const next = text[i + 1] || "";
      if ((!prev || /[\s(>]/.test(prev)) && next && !/[\s_]/.test(next)) {
        const closeIdx = findClosingEmphasis(text, i + 1, "_");
        if (closeIdx > i + 1) {
          const inner = text.slice(i + 1, closeIdx);
          if (inner.trim()) {
            flushPlain();
            tokens.push({ type: "em", children: tokenizeInline(inner) });
            i = closeIdx + 1;
            continue;
          }
        }
      }
    }

    plainBuffer += text[i];
    i += 1;
  }

  flushPlain();
  return tokens;
}

function getUnclosedInlineMathDelimiter(text) {
  let i = 0;
  while (i < text.length) {
    if (text[i] === "`" && !isEscaped(text, i)) {
      const nlIdx = text.indexOf("\n", i + 1);
      const codeEnd = text.indexOf("`", i + 1);
      if (codeEnd > i + 1 && (nlIdx === -1 || codeEnd < nlIdx)) {
        i = codeEnd + 1;
        continue;
      }
    }
    if (text.startsWith("$$", i) && !isEscaped(text, i)) {
      const closeIdx = findUnescapedDelimiter(text, i + 2, "$$");
      if (closeIdx === -1) return "$$";
      i = closeIdx + 2;
      continue;
    }
    if (text.startsWith("\\[", i) && !isEscaped(text, i)) {
      const closeIdx = findUnescapedDelimiter(text, i + 2, "\\]");
      if (closeIdx === -1) return "\\[";
      i = closeIdx + 2;
      continue;
    }
    if (text.startsWith("\\(", i) && !isEscaped(text, i)) {
      const closeIdx = findUnescapedDelimiter(text, i + 2, "\\)");
      if (closeIdx === -1) return "\\(";
      i = closeIdx + 2;
      continue;
    }
    if (text[i] === "$" && !isEscaped(text, i) && text[i + 1] !== "$") {
      const closeIdx = findClosingDollar(text, i);
      if (closeIdx === -1) {
        const nextDollar = findNextUnescapedDollar(text, i + 1);
        if (nextDollar === -1) {
          // Only keep paragraph lines open for '$' if it looks like math rather than '$5' currency
          const tail = text.slice(i + 1);
          if (!/^\d+(?:\.\d+)?[.,;:!?)]*\s*$/.test(tail.trim())) {
            return "$";
          }
          return null;
        }
        i = nextDollar;
        continue;
      }
      i = closeIdx + 1;
      continue;
    }
    i += 1;
  }
  return null;
}

export function isDividerLine(trimmed) {
  return /^(?:[-*_]\s*){3,}$/.test(trimmed);
}

export function splitTableRow(line) {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|")) trimmed = trimmed.slice(0, -1);
  return trimmed.split("|").map(cell => cell.trim());
}

export function isTableSeparator(line) {
  const trimmed = line.trim();
  if (!trimmed.includes("|") || !trimmed.includes("-")) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every(cell => /^:?-{2,}:?$/.test(cell.trim()));
}

export function getOrderedMatch(line) {
  return line.match(/^\s*(\d+)\.\s+(.+)$/);
}

export function getUnorderedMatch(line) {
  return line.match(/^\s*[-*•]\s+(.+)$/);
}

function isBlockStarter(lines, idx) {
  const trimmed = lines[idx].trim();
  if (!trimmed) return true;
  if (
    trimmed.startsWith("```") ||
    trimmed.startsWith("$$") ||
    trimmed.startsWith("\\[") ||
    /^#{1,4}\s+/.test(trimmed) ||
    isDividerLine(trimmed) ||
    trimmed.startsWith(">") ||
    Boolean(getUnorderedMatch(lines[idx])) ||
    Boolean(getOrderedMatch(lines[idx]))
  ) {
    return true;
  }
  if (
    trimmed.includes("|") &&
    idx + 1 < lines.length &&
    isTableSeparator(lines[idx + 1])
  ) {
    return true;
  }
  return false;
}

function lineClosesMathDelimiter(line, openDelim) {
  if (!openDelim) return false;
  if (openDelim === "$") {
    return /(?:^|[^\\])\$(?!\d)/.test(line);
  }
  const closeDelim = openDelim === "$$" ? "$$" : openDelim === "\\[" ? "\\]" : "\\)";
  return line.includes(closeDelim);
}

function isHardBlockBoundaryDuringMath(lines, idx, openDelim) {
  const raw = lines[idx];
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (
    trimmed.startsWith("```") ||
    /^#{1,4}\s+/.test(trimmed) ||
    isDividerLine(trimmed) ||
    trimmed.startsWith(">") ||
    Boolean(getOrderedMatch(raw))
  ) {
    return true;
  }
  if (
    trimmed.includes("|") &&
    idx + 1 < lines.length &&
    isTableSeparator(lines[idx + 1])
  ) {
    return true;
  }
  const ulMatch = getUnorderedMatch(raw);
  if (ulMatch) {
    // Allow negative math continuations like '- 0.4 \text{ kg}$' when closing an open math expression
    const looksLikeMathContinuation =
      /^\s*-\s*[\d\\(]/.test(raw) &&
      !/^\s*[-*•]\s+\*\*/.test(raw) &&
      lineClosesMathDelimiter(raw, openDelim);
    return !looksLikeMathContinuation;
  }
  return false;
}

function findBlockMathCloseLine(lines, startIdx, closeDelim) {
  for (let j = startIdx; j < lines.length; j += 1) {
    const t = lines[j].trim();
    if (!t || t.startsWith("```")) {
      return -1;
    }
    if (t.includes(closeDelim)) {
      return j;
    }
  }
  return -1;
}

/**
 * Parse bounded Markdown text into structured blocks, preserving multiline
 * inline math expressions across wrapped lines in paragraphs and lists.
 */
export function parseMarkdownBlocks(content) {
  if (typeof content !== "string" || !content.trim()) {
    return [];
  }

  const boundedContent =
    content.length > MAX_MARKDOWN_CHARS
      ? `${content.slice(0, MAX_MARKDOWN_CHARS)}...`
      : content;
  const lines = boundedContent.replace(/\r\n/g, "\n").split("\n");
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith("```")) {
      const codeLines = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: "code", content: codeLines.join("\n") });
      continue;
    }

    // Multi-line or single-line display math ($$...$$ or \[...\])
    if (trimmed.startsWith("$$")) {
      const closeSameLine = trimmed.indexOf("$$", 2);
      if (closeSameLine !== -1) {
        if (closeSameLine === trimmed.length - 2 && trimmed.length > 4) {
          blocks.push({
            type: "math-block",
            expr: trimmed.slice(2, -2).trim()
          });
          i += 1;
          continue;
        }
        // If text follows closing '$$' on the same line, fall through to inline paragraph parsing
      } else {
        const closeLine = findBlockMathCloseLine(lines, i + 1, "$$");
        if (closeLine !== -1 && lines[closeLine].trim().endsWith("$$")) {
          const mathLines = [trimmed.slice(2)];
          for (let j = i + 1; j < closeLine; j += 1) {
            mathLines.push(lines[j]);
          }
          mathLines.push(lines[closeLine].trim().slice(0, -2));
          blocks.push({
            type: "math-block",
            expr: mathLines.join("\n").trim()
          });
          i = closeLine + 1;
          continue;
        }
        // Unclosed or inline-mixed $$ falls through to bounded paragraph parsing
      }
    }

    if (trimmed.startsWith("\\[")) {
      const closeSameLine = trimmed.indexOf("\\]", 2);
      if (closeSameLine !== -1) {
        if (closeSameLine === trimmed.length - 2 && trimmed.length > 4) {
          blocks.push({
            type: "math-block",
            expr: trimmed.slice(2, -2).trim()
          });
          i += 1;
          continue;
        }
      } else {
        const closeLine = findBlockMathCloseLine(lines, i + 1, "\\]");
        if (closeLine !== -1 && lines[closeLine].trim().endsWith("\\]")) {
          const mathLines = [trimmed.slice(2)];
          for (let j = i + 1; j < closeLine; j += 1) {
            mathLines.push(lines[j]);
          }
          mathLines.push(lines[closeLine].trim().slice(0, -2));
          blocks.push({
            type: "math-block",
            expr: mathLines.join("\n").trim()
          });
          i = closeLine + 1;
          continue;
        }
      }
    }

    // Horizontal divider
    if (isDividerLine(trimmed)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    // Heading (# to ####)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      blocks.push({
        type: "heading",
        level: headingMatch[1].length,
        tokens: tokenizeInline(headingMatch[2])
      });
      i += 1;
      continue;
    }

    // Markdown Table
    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = splitTableRow(trimmed).map(h => tokenizeInline(h));
      const alignments = splitTableRow(lines[i + 1]).map(cell => {
        const c = cell.trim();
        if (c.startsWith(":") && c.endsWith(":")) return "center";
        if (c.endsWith(":")) return "right";
        return "left";
      });
      i += 2;
      const rows = [];
      while (
        i < lines.length &&
        lines[i].trim().includes("|") &&
        !isDividerLine(lines[i].trim())
      ) {
        rows.push(splitTableRow(lines[i]).map(cell => tokenizeInline(cell)));
        i += 1;
      }
      blocks.push({ type: "table", headers, alignments, rows });
      continue;
    }

    // Blockquote
    if (trimmed.startsWith(">")) {
      const quoteLines = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push({
        type: "blockquote",
        tokens: tokenizeInline(quoteLines.join("\n"))
      });
      continue;
    }

    // Unordered list (supports wrapped continuation lines & multiline inline math)
    if (getUnorderedMatch(line)) {
      const items = [];
      while (i < lines.length) {
        const m = getUnorderedMatch(lines[i]);
        if (!m) break;
        const itemLines = [m[1]];
        i += 1;
        while (i < lines.length) {
          const currTrim = lines[i].trim();
          if (!currTrim) break;
          const openDelim = getUnclosedInlineMathDelimiter(itemLines.join("\n"));
          if (openDelim) {
            if (isHardBlockBoundaryDuringMath(lines, i, openDelim)) break;
            itemLines.push(currTrim);
            i += 1;
            continue;
          }
          if (isBlockStarter(lines, i)) break;
          itemLines.push(currTrim);
          i += 1;
        }
        items.push(tokenizeInline(itemLines.join("\n")));
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    // Ordered list (preserves explicit item numbers, nested sub-items, and wrapped lines)
    if (getOrderedMatch(line)) {
      const items = [];
      while (i < lines.length) {
        const ord = getOrderedMatch(lines[i]);
        if (!ord) break;

        const itemLines = [ord[2]];
        const subItems = [];
        i += 1;

        while (i < lines.length) {
          const subLine = lines[i];
          const subTrim = subLine.trim();
          if (!subTrim) {
            if (i + 1 < lines.length && getOrderedMatch(lines[i + 1])) {
              i += 1;
            }
            break;
          }
          const subBullet = /^\s{2,}[-*•]\s+(.+)$/.exec(subLine);
          if (subBullet) {
            const subLines = [subBullet[1]];
            i += 1;
            while (i < lines.length) {
              const sTrim = lines[i].trim();
              if (!sTrim) break;
              const openDelim = getUnclosedInlineMathDelimiter(subLines.join("\n"));
              if (openDelim) {
                if (isHardBlockBoundaryDuringMath(lines, i, openDelim)) break;
                subLines.push(sTrim);
                i += 1;
                continue;
              }
              if (isBlockStarter(lines, i)) break;
              subLines.push(sTrim);
              i += 1;
            }
            subItems.push(tokenizeInline(subLines.join("\n")));
            continue;
          }

          if (subItems.length === 0) {
            const openDelim = getUnclosedInlineMathDelimiter(itemLines.join("\n"));
            if (openDelim) {
              if (isHardBlockBoundaryDuringMath(lines, i, openDelim)) break;
              itemLines.push(subTrim);
              i += 1;
              continue;
            }
            if (!isBlockStarter(lines, i)) {
              itemLines.push(subTrim);
              i += 1;
              continue;
            }
          }
          break;
        }

        items.push({
          num: Number(ord[1]),
          tokens: tokenizeInline(itemLines.join("\n")),
          subItems
        });
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    // Paragraph (collect consecutive lines; keep multiline inline math intact)
    const paraLines = [];
    while (i < lines.length) {
      const currTrim = lines[i].trim();
      if (!currTrim) break;
      if (currTrim.startsWith("```")) break;

      if (paraLines.length > 0) {
        const openDelim = getUnclosedInlineMathDelimiter(paraLines.join("\n"));
        if (openDelim) {
          if (isHardBlockBoundaryDuringMath(lines, i, openDelim)) break;
        } else if (isBlockStarter(lines, i)) {
          break;
        }
      }

      paraLines.push(currTrim);
      i += 1;
    }

    if (paraLines.length > 0) {
      blocks.push({
        type: "paragraph",
        tokens: tokenizeInline(paraLines.join("\n"))
      });
    } else {
      i += 1;
    }
  }

  return blocks;
}
