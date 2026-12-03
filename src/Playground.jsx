import { useState } from 'react';
import {
  BarChart3, CalendarDays, ChevronDown, ChevronRight, CircleCheck, Clock3, CodeXml, Copy, Database, Download,
  Expand, Eye, GraduationCap, Hash, KeyRound, Lightbulb, LoaderCircle, MoveUpRight, Play, Plus, RotateCcw,
  Search, SquareTerminal, Table2, Trash2, Trophy, Type, X,
} from 'lucide-react';
import Editor from './Editor.jsx';
import Results, { downloadResult } from './Results.jsx';
import { DAILY_CHALLENGE, LEVELS } from './data.js';
import { progressAt } from './storage.js';

export function Summary({ schema, state }) {
  const metrics = [
    { label: 'Tables', value: schema.length, Icon: Database, color: 'green' },
    { label: 'Queries Run', value: state.queries, Icon: CodeXml, color: 'orange' },
    { label: 'Challenges Solved', value: state.solved.length, Icon: Trophy, color: 'gold' },
  ];
  return <section className="summary-row" aria-label="Playground overview">
    <p className="tagline">Write, run and learn SQL with <strong>real datasets.</strong></p>
    <div className="metrics">
      {metrics.map(({ label, value, Icon, color }) => <div className="metric" key={label}>
        <span className={'metric-icon ' + color}><Icon /></span>
        <div><span>{label}</span><strong>{value}</strong></div>
      </div>)}
    </div>
  </section>;
}

export function Explorer({ schema, status, retry, preview, insert, busy }) {
  const [expanded, setExpanded] = useState(['employees']);
  const [search, setSearch] = useState('');
  const needle = search.trim().toLowerCase();
  const matches = schema.filter(({ name, columns }) => !needle || name.includes(needle) || columns.some((column) => column.name.includes(needle)));
  const toggle = (name) => setExpanded((current) => current.includes(name) ? current.filter((item) => item !== name) : [...current, name]);
  function searchSchema(value) {
    setSearch(value);
    const term = value.trim().toLowerCase();
    if (!term) return;
    const columnMatches = schema.filter((table) => table.columns.some((column) => column.name.includes(term)));
    setExpanded((current) => [...new Set([...current, ...columnMatches.map(({ name }) => name)])]);
  }
  return <section className="panel explorer" aria-labelledby="explorer-title">
    <div className="panel-heading">
      <h2 id="explorer-title"><Database /> Database Explorer</h2>
      <button className="plain-icon" type="button" title="Restart database" aria-label="Restart database" disabled={busy || status.name === 'loading'} onClick={retry}><RotateCcw size={19} /></button>
    </div>
    <details className="engine-details">
      <summary className="engine-select">
        <span className={'status-dot ' + status.name} /><span className="duck-logo" aria-hidden="true" /> DuckDB (In-Browser)
        <ChevronDown size={18} />
      </summary>
      <div className="popover engine-popover">
        <strong>DuckDB SQL</strong><p>Fictional business dataset · Short-lived in-memory worker</p>
        <span role="status">{status.name === 'ready' ? 'Engine ready' : status.name === 'loading' ? 'Engine loading' : status.message}</span>
      </div>
    </details>
    <label className="search-box"><Search size={20} /><input type="search" aria-label="Search tables or columns" placeholder="Search tables or columns…" value={search} onChange={(event) => searchSchema(event.target.value)} /></label>
    {status.name === 'loading' && <p className="explorer-note" role="status"><LoaderCircle className="spin" size={17} /> Loading the database…</p>}
    {status.name === 'error' && <div className="explorer-note" role="alert"><p>{status.message}</p><button className="secondary-button" onClick={retry}>Retry database</button></div>}
    {status.name === 'ready' && matches.length === 0 && <p className="explorer-note">No tables or columns match your search.</p>}
    {matches.map(({ name, count, columns }) => {
      const open = expanded.includes(name);
      return <div className={'schema-table' + (open ? ' expanded' : '')} key={name}>
        <button type="button" className="schema-toggle" aria-expanded={open} aria-controls={'schema-' + name} onClick={() => toggle(name)}>
          {open ? <ChevronDown size={19} /> : <ChevronRight size={19} />} <Table2 size={21} />
          <strong>{name}</strong><span>({columns.length} columns)</span>
        </button>
        {open && <div id={'schema-' + name}>
          <div className="schema-columns">
            {columns.filter((column) => !needle || name.includes(needle) || column.name.includes(needle)).map((column) => {
              const Icon = column.primary ? KeyRound : column.type.includes('DATE') ? CalendarDays :
                /INT|DECIMAL|DOUBLE/.test(column.type) ? Hash : Type;
              return <button type="button" key={column.name} className="schema-column" title={'Insert ' + column.name}
                aria-label={'Insert ' + column.name + (column.primary ? ', primary key, ' : ', ') + column.type} onClick={() => insert(column.name)}>
                <Icon size={17} className={column.primary ? 'gold-text' : ''} /><span>{column.name}</span><small>{column.type}</small>
              </button>;
            })}
          </div>
          <div className="schema-actions"><span>{count} rows</span>
            <button type="button" className="schema-action" onClick={() => insert(name)} title={'Insert ' + name}><MoveUpRight size={14} /> Insert</button>
            <button type="button" className="schema-action" onClick={() => preview(name)} disabled={busy} title={'Preview ' + name}><Eye size={15} /> Preview</button>
          </div>
        </div>}
      </div>;
    })}
  </section>;
}

export function LearningSidebar({ state, chooseChallenge, navigate, sql }) {
  const icons = [SquareTerminal, Clock3, BarChart3];
  const tips = [
    'Use GROUP BY to aggregate data by a column.',
    'Use AVG(), SUM(), and COUNT() for calculations.',
    'Use ORDER BY to sort results (ASC or DESC).',
    'Use LIMIT to get the top N records.',
  ];
  if (/\bJOIN\b/i.test(sql) && !/\bGROUP\s+BY\b/i.test(sql)) tips[0] = 'Use JOIN with ON to match related records.';
  if (/\bNULL\b/i.test(sql)) tips[1] = 'Use IS NULL to find missing values.';
  return <aside className="learning-sidebar" aria-label="SQL learning dashboard">
    <section className="panel sidebar-panel path-panel" aria-labelledby="path-title">
      <div className="panel-heading"><h2 id="path-title"><GraduationCap /> Learning Path</h2></div>
      <div className="path-list">
        {LEVELS.map((level, i) => {
          const Icon = icons[i];
          const progress = progressAt(state, level);
          return <button className={'path-row level-' + i} type="button" key={level} onClick={() => navigate(level)}>
            <Icon size={24} />
            <span><span className="path-label"><span>{level}</span><span>{progress}%</span></span>
              <progress max="100" value={progress} aria-label={level + ' progress'} /></span>
          </button>;
        })}
      </div>
    </section>
    <section className="panel sidebar-panel daily-panel" aria-labelledby="daily-title">
      <div className="panel-heading"><h2 id="daily-title"><Trophy /> Today’s SQL Challenge</h2><span className="difficulty intermediate">{DAILY_CHALLENGE.level}</span></div>
      <p>Find the top 3 departments with the highest average salary from the employees table.</p>
      <button type="button" className="solve-button" onClick={() => chooseChallenge(DAILY_CHALLENGE)}>
        {state.solved.includes(DAILY_CHALLENGE.id) ? <CircleCheck /> : <CodeXml />}
        {state.solved.includes(DAILY_CHALLENGE.id) ? 'Review Challenge' : 'Solve Challenge'} <ChevronRight size={20} />
      </button>
    </section>
    <section className="panel sidebar-panel tips-panel" aria-labelledby="tips-title">
      <div className="panel-heading"><h2 id="tips-title"><Lightbulb /> Query Tips</h2></div>
      <ul>{tips.map((tip) => <li key={tip}>{tip}</li>)}</ul>
    </section>
  </aside>;
}

export function Workspace({
  editorRef, active, tabs, setTab, closeTab, addTab, updateSql, reset, run, copy, result, error, busy, ready,
  settings, challenge, submit, verdict, resultLabel,
}) {
  const [tall, setTall] = useState(false);
  return <div className="sql-workspace">
    <section className="panel workspace-panel" aria-label={challenge ? 'Challenge SQL workspace' : 'SQL workspace'}>
      <div className="editor-top">
        <div className="editor-tabs" aria-label="Query files">
          {tabs.map((tab) => <div className={'query-tab' + (tab.id === active.id ? ' selected' : '')} key={tab.id}>
            <button aria-pressed={tab.id === active.id} onClick={() => setTab(tab.id)}>{tab.name}</button>
            {!challenge && <button type="button" className="tab-close" title={'Close ' + tab.name} aria-label={'Close ' + tab.name} onClick={() => closeTab(tab.id)}><X size={16} /></button>}
          </div>)}
          {!challenge && <button type="button" className="icon-button add-tab" title="New query tab" aria-label="New query tab" disabled={tabs.length >= 8} onClick={addTab}><Plus size={21} /></button>}
        </div>
        <span className="dialect"><Database size={17} /> DuckDB SQL</span>
      </div>
      <Editor key={active.id} label={challenge ? 'Challenge SQL editor' : 'SQL editor'} editorRef={editorRef}
        value={active.sql} onChange={updateSql} onRun={run} wrap={settings.wrap} fontSize={settings.fontSize} tall={tall} />
      <div className="editor-toolbar">
        <div className="tool-cluster">
          <button type="button" className="icon-button" title="Copy SQL" aria-label="Copy SQL" onClick={() => copy(active.sql, 'SQL copied')}><Copy size={19} /></button>
          <button type="button" className="icon-button" title="Reset query" aria-label="Reset query" onClick={reset}><RotateCcw size={19} /></button>
          <button type="button" className="icon-button" title="Clear editor" aria-label="Clear editor" onClick={() => updateSql('')}><Trash2 size={19} /></button>
          <button type="button" className="icon-button resize-button" title={tall ? 'Restore editor height' : 'Expand editor'} aria-label={tall ? 'Restore editor height' : 'Expand editor'} aria-pressed={tall}
            onClick={() => setTall(!tall)}><Expand size={17} /></button>
        </div>
        <div className="tool-cluster action-cluster">
          <button type="button" className="run-button" disabled={busy || !ready} onClick={run} title="Run query (Ctrl/⌘ + Enter)">
            {busy ? <LoaderCircle size={20} className="spin" /> : <Play size={19} fill="currentColor" />} {busy ? 'Running…' : 'Run Query'}
          </button>
          {challenge ? <button type="button" className="export-button" disabled={busy || !ready} onClick={submit}><CircleCheck size={19} /> Submit Solution</button>
            : <details className={'export-menu' + (!result || error || busy ? ' disabled-menu' : '')}>
              <summary className="export-button" aria-disabled={!result || !!error || busy}><Download size={19} /> Export <ChevronDown size={17} /></summary>
              {result && !error && !busy && <div className="popover export-popover">
                {['csv', 'json'].map((format) => <button type="button" key={format} onClick={(event) => {
                  downloadResult(result, format);
                  event.currentTarget.closest('details').open = false;
                }}>{format.toUpperCase()}</button>)}
              </div>}
            </details>}
        </div>
      </div>
    </section>
    {verdict && <p className={'verdict ' + (verdict.solved ? 'correct' : '')} role="status">{verdict.message}</p>}
    <Results key={result?.id ?? 'empty'} result={result} error={error} working={busy} label={resultLabel} pageSize={settings.pageSize} copy={copy} />
  </div>;
}
