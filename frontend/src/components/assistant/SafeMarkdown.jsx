import { Fragment } from "react";
import "katex/dist/katex.min.css";
import {
  formatReadableMath,
  parseMarkdownBlocks,
  renderKatexSafe
} from "../../utils/markdownMath";

/**
 * Render an isolated LaTeX math expression via KaTeX with unsafe trust disabled.
 * Degrades gracefully into readable text if malformed, oversized, or rejected.
 */
function MathExpression({ expr, displayMode = false }) {
  const html = renderKatexSafe(expr, displayMode);

  if (html === null) {
    const readable = formatReadableMath(expr, { displayMode });
    if (!readable) return null;
    return displayMode ? (
      <div className="md-math-block md-math-fallback">{readable}</div>
    ) : (
      <span className="md-math-fallback">{readable}</span>
    );
  }

  if (displayMode) {
    return (
      <div
        className="md-math-block"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  return (
    <span
      className="md-math-inline"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

function renderInlineTokens(tokens, keyPrefix, { preserveLineBreaks = true } = {}) {
  if (!Array.isArray(tokens) || tokens.length === 0) {
    return null;
  }

  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (token.type) {
      case "text":
        return <Fragment key={key}>{token.value}</Fragment>;
      case "linebreak":
        return preserveLineBreaks ? <br key={key} /> : <Fragment key={key}>{" "}</Fragment>;
      case "code":
        return (
          <code key={key} className="md-inline-code">
            {token.value}
          </code>
        );
      case "math":
        return (
          <MathExpression
            key={key}
            expr={token.expr}
            displayMode={token.displayMode}
          />
        );
      case "link":
        return (
          <a
            key={key}
            href={token.href}
            target="_blank"
            rel="noopener noreferrer"
            className="md-link"
          >
            {token.label}
          </a>
        );
      case "strong":
        return (
          <strong key={key}>
            {renderInlineTokens(token.children, `${key}-b`, { preserveLineBreaks })}
          </strong>
        );
      case "em":
        return (
          <em key={key}>
            {renderInlineTokens(token.children, `${key}-i`, { preserveLineBreaks })}
          </em>
        );
      default:
        return null;
    }
  });
}

export default function SafeMarkdown({ content }) {
  const parsedBlocks = parseMarkdownBlocks(content);
  if (parsedBlocks.length === 0) {
    return null;
  }

  const renderedBlocks = parsedBlocks.map((block, bIdx) => {
    switch (block.type) {
      case "code":
        return (
          <pre key={`code-${bIdx}`} className="md-code-block">
            <code>{block.content}</code>
          </pre>
        );
      case "math-block":
        return (
          <MathExpression
            key={`dm-${bIdx}`}
            expr={block.expr}
            displayMode
          />
        );
      case "hr":
        return <hr key={`hr-${bIdx}`} className="md-divider" />;
      case "heading": {
        const Tag =
          block.level === 1
            ? "h3"
            : block.level === 2
              ? "h4"
              : block.level === 3
                ? "h5"
                : "h6";
        return (
          <Tag key={`h-${bIdx}`} className="md-heading">
            {renderInlineTokens(block.tokens, `h-${bIdx}`)}
          </Tag>
        );
      }
      case "table":
        return (
          <div key={`tbl-${bIdx}`} className="md-table-wrap">
            <table className="md-table">
              <thead>
                <tr>
                  {block.headers.map((headerTokens, cIdx) => (
                    <th
                      key={`th-${cIdx}`}
                      style={{ textAlign: block.alignments[cIdx] || "left" }}
                    >
                      {renderInlineTokens(headerTokens, `th-${bIdx}-${cIdx}`, {
                        preserveLineBreaks: false
                      })}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, rIdx) => (
                  <tr key={`tr-${rIdx}`}>
                    {block.headers.map((_, cIdx) => (
                      <td
                        key={`td-${rIdx}-${cIdx}`}
                        style={{ textAlign: block.alignments[cIdx] || "left" }}
                      >
                        {renderInlineTokens(
                          row[cIdx] || [],
                          `td-${bIdx}-${rIdx}-${cIdx}`,
                          { preserveLineBreaks: false }
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      case "blockquote":
        return (
          <blockquote key={`q-${bIdx}`} className="md-blockquote">
            {renderInlineTokens(block.tokens, `q-${bIdx}`, {
              preserveLineBreaks: false
            })}
          </blockquote>
        );
      case "ul":
        return (
          <ul key={`ul-${bIdx}`} className="md-list md-unordered-list">
            {block.items.map((itemTokens, idx) => (
              <li key={`uli-${idx}`}>
                {renderInlineTokens(itemTokens, `ul-${bIdx}-${idx}`, {
                  preserveLineBreaks: false
                })}
              </li>
            ))}
          </ul>
        );
      case "ol": {
        const startNum = block.items[0]?.num || 1;
        return (
          <ol
            key={`ol-${bIdx}`}
            start={startNum}
            className="md-list md-ordered-list"
          >
            {block.items.map((item, idx) => (
              <li key={`oli-${idx}`} value={item.num}>
                {renderInlineTokens(item.tokens, `ol-${bIdx}-${idx}`, {
                  preserveLineBreaks: false
                })}
                {item.subItems.length > 0 && (
                  <ul className="md-list md-unordered-list md-sublist">
                    {item.subItems.map((subTokens, sIdx) => (
                      <li key={`sli-${sIdx}`}>
                        {renderInlineTokens(
                          subTokens,
                          `ol-${bIdx}-${idx}-sub-${sIdx}`,
                          { preserveLineBreaks: false }
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        );
      }
      case "paragraph":
        return (
          <p key={`p-${bIdx}`} className="md-paragraph">
            {renderInlineTokens(block.tokens, `p-${bIdx}`)}
          </p>
        );
      default:
        return null;
    }
  });

  return <div className="md-content">{renderedBlocks}</div>;
}
