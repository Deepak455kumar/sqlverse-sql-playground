import { lazy, Suspense, useState } from 'react';
import { ArrowDownUp, BarChart3, ChevronLeft, ChevronRight, CircleCheck, CircleX, LoaderCircle, Table2, Zap } from 'lucide-react';
import { cellText, compareCells, exportCsv, exportJson } from './results.js';

const ResultChart = lazy(() => import('./ResultChart.jsx'));
const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 });

export function downloadResult(result, format) {
  const isCsv = format === 'csv';
  const blob = new Blob([isCsv ? exportCsv(result) : exportJson(result)], { type: isCsv ? 'text/csv;charset=utf-8' : 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'sqlverse-results.' + format;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Results({ result, error, working, pageSize, copy, label }) {
  return <section className="panel results-panel" aria-labelledby="results-title">
    <div className="panel-heading results-heading">
      <h2 id="results-title"><Table2 /> {label || 'Query Results'}</h2>
      <div className="result-badges" role="status" aria-live="polite">
        {working && <span className="badge"><LoaderCircle className="spin" /> Executing query</span>}
        {!working && error && <span className="badge error-badge"><CircleX /> Query error</span>}
        {!working && result && !error && <>
          <span className="badge success"><CircleCheck /> {result.rows.length}{result.truncated ? '+' : ''} {result.rows.length === 1 ? 'row' : 'rows'}</span>
          <span className="badge duration"><Zap /> Executed in {Math.round(result.duration)}ms</span>
        </>}
      </div>
    </div>
    {error ? <div className="result-message error-message" role="alert"><pre>{error}</pre></div>
      : !result ? <div className="result-message">{working ? 'Waiting for DuckDB to return results.' : 'Run a query to see its results here.'}</div>
      : <ResultData result={result} pageSize={pageSize} copy={copy} />}
  </section>;
}

function ResultData({ result, pageSize, copy }) {
  const [sorting, setSorting] = useState(null);
  const [page, setPage] = useState(0);
  const [chart, setChart] = useState(false);
  const { columns, rows, truncated } = result;
  const indexed = rows.map((row, index) => ({ row, index }));
  if (sorting) {
    const { column, direction } = sorting;
    indexed.sort((a, b) => direction * compareCells(a.row[column], b.row[column], columns[column].kind));
  }
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const visiblePage = Math.min(page, totalPages - 1);
  const start = visiblePage * pageSize;
  const compatibility = rows.length > 0 && columns.some(({ kind }) => kind !== 'other');
  return <>
    <div className="result-scroll" tabIndex={0} aria-label="Scrollable query results">
      <table>
        <caption className="sr-only">Rows returned by the query</caption>
        <thead><tr><th scope="col" className="index-column">#</th>
          {columns.map(({ name }, i) => <th scope="col" key={i} aria-sort={sorting?.column === i ? sorting.direction === 1 ? 'ascending' : 'descending' : 'none'}>
            <button className="sort-button" onClick={() => { setSorting({ column: i, direction: sorting?.column === i ? -sorting.direction : 1 }); setPage(0); }}>
              {name === 'department' ? 'Department' : name} <ArrowDownUp size={14} />
            </button>
          </th>)}
        </tr></thead>
        <tbody>
          {indexed.slice(start, start + pageSize).map(({ row, index }, pageIndex) => <tr key={index}>
            <td className="index-column">{start + pageIndex + 1}</td>
            {row.map((value, i) => {
              const text = cellText(value);
              // Salary columns in the sample dataset are in INR. Export always uses the raw value.
              const salary = ['salary', 'avg_salary'].includes(columns[i].name) && columns[i].kind !== 'other' &&
                /^-?\d{1,9}(?:\.\d{1,2})?$/.test(text);
              const shown = value === null ? 'NULL' : value === '' ? '""' : salary ? inr.format(Number(text)) : text;
              return <td key={i}><button className={'cell' + (value === null ? ' null-cell' : '')}
                title={text} aria-label={'Copy ' + columns[i].name + ': ' + shown} onClick={() => copy(text, 'Cell copied')}>{shown}</button></td>;
            })}
          </tr>)}
        </tbody>
      </table>
      {rows.length === 0 && <div className="empty-rows">This query returned zero rows.</div>}
    </div>
    <div className="result-footer">
      <span>{truncated ? 'First 500 rows captured. Add LIMIT or narrow the query.' : totalPages > 1 ? `Rows ${start + 1}–${Math.min(start + pageSize, rows.length)} of ${rows.length}` : ''}</span>
      <div className="result-controls">
        {compatibility && <button className="quiet-button" type="button" aria-pressed={chart} onClick={() => setChart(!chart)}><BarChart3 size={16} /> Chart</button>}
        {totalPages > 1 && <>
          <button className="icon-button" title="Previous page" aria-label="Previous page" disabled={!visiblePage} onClick={() => setPage(visiblePage - 1)}><ChevronLeft size={17} /></button>
          <span aria-label="Current result page">{visiblePage + 1} / {totalPages}</span>
          <button className="icon-button" title="Next page" aria-label="Next page" disabled={visiblePage >= totalPages - 1} onClick={() => setPage(visiblePage + 1)}><ChevronRight size={17} /></button>
        </>}
      </div>
    </div>
    {chart && <Suspense fallback={<p className="result-message">Loading chart tools…</p>}><ResultChart result={result} /></Suspense>}
  </>;
}
