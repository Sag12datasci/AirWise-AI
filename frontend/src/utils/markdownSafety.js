/**
 * Strip ASCII control characters (except newline and carriage return).
 */
export function stripUnsafeControlChars(text) {
  if (typeof text !== "string") return "";
  let out = "";
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code === 10 || code === 13 || (code >= 32 && code !== 127)) {
      out += text[i];
    }
  }
  return out;
}

/**
 * Validate Markdown hyperlink targets. Allows ONLY explicit http: / https: URLs
 * without whitespace or executable schemes (blocks javascript:, data:, vbscript:, file:).
 */
export function sanitizeMarkdownUrl(rawUrl) {
  if (typeof rawUrl !== "string") return null;
  const cleaned = stripUnsafeControlChars(rawUrl).trim();
  if (!cleaned || cleaned.length > 1000) return null;

  // Reject HTML entity tricks or embedded whitespace/tabs in URL scheme
  if (/[\s<>]/.test(cleaned)) return null;

  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

/**
 * Defense-in-depth check ensuring rendered KaTeX markup never contains
 * unexpected script tags, inline event handlers, or executable URLs.
 */
export function isSafeKatexMarkup(html) {
  if (typeof html !== "string" || !html) return false;
  return !/<\s*(?:script|iframe|object|embed|svg)\b|\son[a-z]+\s*=|javascript\s*:/i.test(
    html
  );
}

/**
 * Neutralize spreadsheet formula injection in CSV string cells.
 */
export function sanitizeCsvCell(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }
  const str = stripUnsafeControlChars(String(value));
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}
