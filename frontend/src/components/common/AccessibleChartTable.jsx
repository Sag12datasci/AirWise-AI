export default function AccessibleChartTable({
  summary,
  caption,
  columns = [],
  rows = [],
  toggleLabel = "View data table"
}) {
  if (!summary && rows.length === 0) {
    return null;
  }

  return (
    <div className="accessible-chart-meta">
      {summary && <p className="sr-only">{summary}</p>}

      {rows.length > 0 && (
        <details className="chart-data-details">
          <summary>{toggleLabel}</summary>
          <div
            className="chart-data-table-wrap"
            tabIndex={0}
            role="region"
            aria-label={caption || toggleLabel}
          >
            <table className="chart-data-table">
              {caption && <caption>{caption}</caption>}
              <thead>
                <tr>
                  {columns.map(column => (
                    <th key={column} scope="col">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, rowIndex) => (
                  <tr key={rowIndex}>
                    {row.map((cell, cellIndex) => (
                      <td key={cellIndex}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </div>
  );
}
