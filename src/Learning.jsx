import { BookOpen, CircleCheck, Clock3, CodeXml, Copy, Database, GraduationCap, Lightbulb, Play, Settings2, Trash2, Trophy } from 'lucide-react';
import { CHALLENGES, LESSONS, LEVELS } from './data.js';
import { progressAt } from './storage.js';

export function Learn({ state, level, setLevel, complete, tryLesson }) {
  const lessons = LESSONS.filter((item) => item.level === level);
  return <main id="main" className="subpage">
    <div className="page-heading"><div><h1><BookOpen /> Learn SQL</h1><p>Work through DuckDB examples using the SQLVerse dataset.</p></div>
      <span className="page-count"><CircleCheck /> {state.completed.length} of {LESSONS.length} lessons completed</span></div>
    <div className="level-filter" aria-label="Lesson difficulty">{LEVELS.map((name) => <button type="button" key={name}
      aria-pressed={level === name} onClick={() => setLevel(name)}>{name} <span>{progressAt(state, name)}%</span></button>)}</div>
    <div className="lesson-grid">{lessons.map((item) => {
      const done = state.completed.includes(item.id);
      return <article className="panel lesson-card" key={item.id}>
        <h2>{item.topic}</h2><p>{item.explanation}</p>
        <p className="learning-outcome"><GraduationCap size={20} /> {item.outcome}</p>
        <pre tabIndex={0} aria-label={item.topic + ' example SQL'}><code>{item.sql}</code></pre>
        <div className="card-actions">
          <button type="button" className="secondary-button primary-blue" onClick={() => tryLesson(item)}><Play size={15} fill="currentColor" /> Try It</button>
          <button type="button" className="secondary-button" disabled={done} onClick={() => complete(item.id)}><CircleCheck size={16} /> {done ? 'Completed' : 'Mark complete'}</button>
        </div>
      </article>;
    })}</div>
  </main>;
}

export function ChallengeCatalog({ state, choose, level, setLevel }) {
  const items = CHALLENGES.filter((item) => level === 'All' || item.level === level);
  return <main id="main" className="subpage">
    <div className="page-heading"><div><h1><Trophy /> SQL Challenges</h1><p>Query the practice database and submit your results for checking.</p></div>
      <span className="page-count"><CircleCheck /> {state.attempted.length} attempted · {state.solved.length} of {CHALLENGES.length} solved</span></div>
    <div className="level-filter" aria-label="Challenge difficulty">{['All', ...LEVELS].map((name) => <button type="button" key={name}
      aria-pressed={level === name} onClick={() => setLevel(name)}>{name}</button>)}</div>
    <div className="lesson-grid">{items.map((item) => <article className="panel lesson-card" key={item.id}>
      <div className="card-heading"><h2>{item.title}</h2><span className={'difficulty ' + item.level.toLowerCase()}>{item.level}</span></div>
      <p>{item.description}</p>
      <p className="learning-outcome"><CodeXml size={18} /> <code>{item.columns.join(', ')}</code></p>
      <div className="card-actions"><button type="button" className="secondary-button gold-button" onClick={() => choose(item)}>
        {state.solved.includes(item.id) ? <CircleCheck size={18} /> : <CodeXml size={18} />}
        {state.solved.includes(item.id) ? 'Review Challenge' : 'Open Challenge'}
      </button></div>
    </article>)}</div>
  </main>;
}

export function ChallengeBrief({ item, schema, insert, back, solved }) {
  return <aside className="panel challenge-brief">
    <button className="quiet-button back-button" onClick={back}>← All challenges</button>
    <div className="card-heading"><span className={'difficulty ' + item.level.toLowerCase()}>{item.level}</span>
      {solved && <span className="status-text"><CircleCheck size={17} /> Previously solved</span>}</div>
    <h1>{item.title}</h1>
    <p>{item.description}</p>
    <h2>Expected columns</h2>
    <ol>{item.columns.map((column) => <li key={column}><code>{column}</code></li>)}</ol>
    <p className="muted">{item.ordered ? 'Row order matters for this challenge.' : 'Rows can appear in any order.'}</p>
    <details className="hint"><summary><Lightbulb size={18} /> Show hint</summary><p>{item.hint}</p></details>
    <details className="hint"><summary><Database size={18} /> Sample schema</summary>
      {schema.map((table) => <div className="brief-schema" key={table.name}>
        <button onClick={() => insert(table.name)} title={'Insert ' + table.name}>{table.name}</button>
        <p>{table.columns.map(({ name }) => name).join(', ')}</p>
      </div>)}
    </details>
  </aside>;
}

export function History({ state, reopen, copy, remove, clear }) {
  return <main id="main" className="subpage">
    <div className="page-heading"><div><h1><Clock3 /> Query History</h1><p>Recent queries saved in this browser.</p></div>
      <button type="button" className="secondary-button danger-button" disabled={!state.history.length} onClick={clear}><Trash2 size={17} /> Clear history</button></div>
    {state.history.length === 0 ? <div className="panel empty-page"><Clock3 size={31} /><h2>{state.settings.history ? 'No queries saved yet' : 'Query history is turned off'}</h2>
      <p>{state.settings.history ? 'Queries you run will appear here.' : 'Turn on query history in Settings to save future queries.'}</p></div>
      : <div className="history-list">{state.history.map((item) => <article className="panel history-item" key={item.id}>
        <div className="history-meta"><time dateTime={item.timestamp}>{new Date(item.timestamp).toLocaleString()}</time>
          <span className={'badge ' + (item.status === 'success' ? 'success' : 'error-badge')}>{item.status === 'success' ? 'Success' : 'Error'}</span>
          <span>{Math.round(item.duration)}ms</span></div>
        <pre tabIndex={0}>{item.sql}</pre>
        <div className="card-actions">
          <button className="secondary-button primary-blue" onClick={() => reopen(item.sql)}><Play size={15} /> Reopen</button>
          <button className="secondary-button" onClick={() => copy(item.sql, 'SQL copied')}><Copy size={15} /> Copy SQL</button>
          <button className="secondary-button danger-button" onClick={() => remove(item.id)}><Trash2 size={15} /> Delete</button>
        </div>
      </article>)}</div>}
  </main>;
}

export function Settings({ state, setting, resetProgress, clearData }) {
  const { settings } = state;
  return <main id="main" className="subpage">
    <div className="page-heading"><div><h1><Settings2 /> Settings</h1><p>Preferences apply to this browser.</p></div></div>
    <div className="settings-grid">
      <section className="panel setting-card"><h2>Editor &amp; results</h2>
        <label className="setting-row"><span>Editor font size</span><select value={settings.fontSize} onChange={(event) => setting('fontSize', Number(event.target.value))}>
          {[14, 15, 16, 17, 18, 20, 22].map((size) => <option key={size} value={size}>{size} px</option>)}</select></label>
        <label className="setting-row"><span>Wrap long SQL lines</span><input type="checkbox" checked={settings.wrap} onChange={(event) => setting('wrap', event.target.checked)} /></label>
        <label className="setting-row"><span>Result rows per page</span><select value={settings.pageSize} onChange={(event) => setting('pageSize', Number(event.target.value))}>
          {[10, 20, 25, 50].map((size) => <option key={size} value={size}>{size} rows</option>)}</select></label>
      </section>
      <section className="panel setting-card"><h2>Local data</h2>
        <label className="setting-row"><span>Save query history <small>Turning this off clears saved queries.</small></span><input type="checkbox" checked={settings.history} onChange={(event) => setting('history', event.target.checked)} /></label>
        <div className="setting-row"><span>Learning progress <small>{state.completed.length} lessons completed · {state.solved.length} challenges solved</small></span><button className="secondary-button danger-button" onClick={resetProgress}>Reset progress</button></div>
        <div className="setting-row"><span>Clear history, progress, and preferences</span><button className="secondary-button danger-button" onClick={clearData}>Clear local data</button></div>
      </section>
      <section className="panel setting-card about-card"><h2>About the database</h2>
        <p>DuckDB runs against a fictional dataset inside this tab. SQLVerse supports a read-only subset of DuckDB SQL for learning. Use it for queries you write and understand. It does not provide production database access or a security boundary for running arbitrary untrusted SQL.</p>
      </section>
    </div>
  </main>;
}
