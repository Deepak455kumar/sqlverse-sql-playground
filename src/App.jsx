import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, BookOpen, ChevronDown, Clock3, Database, Play, Settings as SettingsIcon, Trophy } from 'lucide-react';
import { CHALLENGES, lessonStarter, STARTER_SQL } from './data.js';
import { database } from './database.js';
import { ChallengeBrief, ChallengeCatalog, History, Learn, Settings } from './Learning.jsx';
import { Explorer, LearningSidebar, Summary, Workspace } from './Playground.jsx';
import { newState, readState, recordAttempt, recordQuery, STORAGE_KEY } from './storage.js';

const NAVIGATION = [
  ['playground', 'Playground', Play], ['learn', 'Learn SQL', BookOpen], ['challenges', 'Challenges', Trophy],
  ['history', 'History', Clock3], ['settings', 'Settings', SettingsIcon],
];
const FIRST_TAB = { id: 'query-1', name: 'query.sql', sql: STARTER_SQL };
const newId = () => crypto.randomUUID?.() ?? String(Date.now()) + '-' + Math.random().toString(36).slice(2);

function readRoute() {
  const [page, id] = location.hash.slice(1).split('/');
  return NAVIGATION.some(([key]) => key === page) ? { page, id } : { page: 'playground' };
}

function Header({ page, status, historyEnabled }) {
  return <header className="site-header">
    <a className="brand" href="#playground" aria-label="SQLVerse Playground">
      <Database className="brand-icon" aria-hidden="true" />
      <span><span className="brand-name">SQL<strong>Verse</strong></span>
        <span className="brand-tagline">Interactive SQL Playground &amp; Learning Studio</span></span>
    </a>
    <nav aria-label="Primary navigation">{NAVIGATION.map(([key, label, Icon]) => <a href={'#' + key} key={key}
      aria-current={page === key ? 'page' : undefined}><Icon size={24} fill={key === 'playground' ? 'currentColor' : 'none'} /><span>{label}</span></a>)}</nav>
    <div className="header-tools">
      <details name="header-menu"><summary className="bell-button" aria-label="Database status" title="Database status"><Bell size={23} /><span className={'bell-dot ' + status.name} /></summary>
        <div className="popover header-popover"><strong>Database status</strong><p>{status.name === 'ready' ? 'DuckDB is ready to run SQL in this browser.' : status.name === 'loading' ? 'The practice database is loading.' : status.message}</p></div></details>
      <details name="header-menu"><summary className="profile-button" aria-label="Local session" title="Local session"><span>SV</span><ChevronDown size={15} /></summary>
        <div className="popover header-popover"><strong>Local session</strong><p>{historyEnabled ? 'Query history is saved in this browser.' : 'Query history is turned off.'}</p>
          <a href="#settings" onClick={(event) => { event.currentTarget.closest('details').open = false; }}>Open settings</a></div></details>
    </div>
  </header>;
}

function Waves() {
  const canvas = useRef(null);
  useEffect(() => {
    const element = canvas.current;
    const ctx = element.getContext('2d');
    if (!ctx) return;
    const resize = () => {
      const { width, height } = element.getBoundingClientRect();
      if (!width || !height) return;
      const pixel = Math.min(window.devicePixelRatio || 1, 2);
      element.width = width * pixel;
      element.height = height * pixel;
      ctx.setTransform(width * pixel / 1600, 0, 0, height * pixel / 900, 0, 0);
      const draw = (start, segments, colors, glow, shadow) => {
        const gradient = ctx.createLinearGradient(start[0], 0, segments.at(-1)[4], 0);
        colors.forEach(([stop, color]) => gradient.addColorStop(stop, color));
        ctx.beginPath();
        ctx.moveTo(...start);
        segments.forEach((coordinates) => ctx.bezierCurveTo(...coordinates));
        ctx.lineCap = 'round';
        ctx.strokeStyle = gradient;
        ctx.lineWidth = glow * 3;
        ctx.globalAlpha = 0.13;
        ctx.stroke();
        ctx.lineWidth = glow;
        ctx.shadowBlur = shadow;
        ctx.shadowColor = colors[1][1];
        ctx.globalAlpha = 0.5;
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.lineWidth = 1.9;
        ctx.globalAlpha = 0.85;
        ctx.stroke();
        ctx.globalAlpha = 1;
      };
      draw([1080, -48], [[1290, -43, 1390, 127, 1610, 153]], [[0, '#003d9c'], [0.48, '#00aaff'], [1, '#00cf6a']], 7, 34);
      draw([-85, 862], [[70, 767, 152, 829, 238, 874], [291, 903, 358, 917, 447, 928]], [[0, '#01408e'], [0.43, '#009fff'], [1, '#0084f0']], 5, 26);
      draw([1110, 935], [[1350, 802, 1377, 958, 1620, 825]], [[0, '#007d47'], [0.40, '#12dc55'], [1, '#00ad30']], 4, 28);
      draw([1240, 943], [[1348, 871, 1512, 898, 1620, 777]], [[0, '#00cc46'], [0.55, '#ffc600'], [1, '#ff9500']], 5, 33);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();
    return () => observer.disconnect();
  }, []);
  return <canvas className="waves" ref={canvas} aria-hidden="true" />;
}

export default function App() {
  const [route, setRoute] = useState(readRoute);
  const [state, setState] = useState(() => readState(window));
  const [status, setStatus] = useState({ name: 'loading' });
  const [schema, setSchema] = useState([]);
  const [tabs, setTabs] = useState([FIRST_TAB]);
  const [activeId, setActiveId] = useState(FIRST_TAB.id);
  const nextTab = useRef(2);
  const [drafts, setDrafts] = useState({});
  const [outputs, setOutputs] = useState({});
  const [busyId, setBusyId] = useState('');
  const running = useRef(false);
  const editorRef = useRef(null);
  const [level, setLevel] = useState('Beginner');
  const [challengeLevel, setChallengeLevel] = useState('All');
  const [toast, setToast] = useState('');
  const toastTimer = useRef(null);
  const bootSequence = useRef(0);
  const challenge = route.page === 'challenges' ? CHALLENGES.find(({ id }) => id === route.id) : null;
  const active = challenge
    ? { id: 'challenge:' + challenge.id, name: 'solution.sql', sql: drafts[challenge.id] ?? lessonStarter(challenge) }
    : tabs.find(({ id }) => id === activeId) ?? tabs[0];
  const output = outputs[active.id] ?? {};

  useEffect(() => {
    const change = () => { setRoute(readRoute()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* Session state stays available. */ }
  }, [state]);

  const boot = useCallback(async (starter) => {
    const sequence = ++bootSequence.current;
    setStatus({ name: 'loading' });
    try {
      const metadata = await database.init();
      if (sequence !== bootSequence.current) return;
      setSchema(metadata);
      if (starter) {
        const result = await database.run(STARTER_SQL);
        if (sequence !== bootSequence.current) return;
        setOutputs((current) => ({ ...current, [FIRST_TAB.id]: { result: { ...result, id: newId() } } }));
      }
      setStatus({ name: 'ready' });
    } catch (error) {
      if (sequence !== bootSequence.current) return;
      setSchema([]);
      setStatus({ name: 'error', message: error.message });
    }
  }, []);

  useEffect(() => { void boot(true); }, [boot]);

  function notify(message) {
    clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = setTimeout(() => setToast(''), 2800);
  }

  async function copy(text, message) {
    try { await navigator.clipboard.writeText(text); notify(message); }
    catch { notify('Clipboard access is unavailable in this browser.'); }
  }

  function navigate(page, id) {
    location.hash = id ? page + '/' + id : page;
    setRoute({ page, id });
  }

  function setTabSql(id, sql) {
    setTabs((current) => current.map((item) => item.id === id ? { ...item, sql } : item));
  }

  function updateSql(sql) {
    if (challenge) setDrafts((current) => ({ ...current, [challenge.id]: sql }));
    else setTabSql(active.id, sql);
  }

  function openSql(sql) {
    setTabSql(activeId, sql);
    setOutputs((current) => ({ ...current, [activeId]: {} }));
    navigate('playground');
  }

  function addTab(sql = '') {
    if (tabs.length >= 8) return;
    const number = nextTab.current++;
    const tab = { id: 'query-' + number, name: 'query-' + number + '.sql', sql };
    setTabs((current) => [...current, tab]);
    setActiveId(tab.id);
  }

  function closeTab(id) {
    const remaining = tabs.filter((tab) => tab.id !== id);
    const index = tabs.findIndex((tab) => tab.id === id);
    if (!remaining.length) {
      const number = nextTab.current++;
      remaining.push({ id: 'query-' + number, name: 'query.sql', sql: STARTER_SQL });
    }
    if (id === activeId) setActiveId(remaining[Math.max(0, index - 1)]?.id ?? remaining[0].id);
    setTabs(remaining);
    setOutputs((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== id)));
  }

  async function execute({ sql, submitting = false, label, store = true }) {
    if (running.current || status.name !== 'ready') return;
    running.current = true;
    const id = active.id;
    setBusyId(id);
    setOutputs((current) => ({ ...current, [id]: { ...current[id], error: '', verdict: null } }));
    let entry;
    let ran = false;
    try {
      const result = await database.run(sql, submitting ? challenge : null);
      ran = true;
      const { verdict, ...data } = result;
      setOutputs((current) => ({ ...current, [id]: { result: { ...data, id: newId() }, label, verdict } }));
      entry = { status: 'success', duration: result.duration };
      if (submitting) setState((current) => recordAttempt(current, challenge.id, verdict.solved));
    } catch (error) {
      ran = error.ran === true;
      entry = { status: 'error', duration: error.duration ?? 0 };
      setOutputs((current) => ({ ...current, [id]: { error: error.message, label } }));
      if (submitting && sql.trim()) setState((current) => recordAttempt(current, challenge.id, false));
      if (error.kind === 'worker') void boot(false);
    } finally {
      if (store && sql.trim()) {
        setState((current) => recordQuery(current, { ...entry, id: newId(), sql: sql.slice(0, 16000), timestamp: new Date().toISOString() }, ran));
      }
      setBusyId('');
      running.current = false;
    }
  }

  const editorSql = () => editorRef.current?.view.state.doc.toString() ?? active.sql;
  const workspace = <Workspace editorRef={editorRef} active={active} updateSql={updateSql}
    tabs={challenge ? [active] : tabs} setTab={setActiveId} closeTab={closeTab} addTab={() => addTab()}
    reset={() => updateSql(challenge ? lessonStarter(challenge) : STARTER_SQL)}
    run={() => execute({ sql: editorSql() })}
    submit={() => execute({ sql: editorSql(), submitting: true })}
    copy={copy} result={output.result} error={output.error} resultLabel={output.label} busy={Boolean(busyId)}
    ready={status.name === 'ready'} settings={state.settings} challenge={challenge} verdict={output.verdict} />;
  const chooseChallenge = (item) => navigate('challenges', item.id);

  return <div className="app">
    <Waves />
    <a className="skip-link" href="#main" onClick={(event) => {
      event.preventDefault();
      const main = document.getElementById('main');
      main.tabIndex = -1;
      main.focus();
    }}>Skip to content</a>
    <Header page={route.page} status={status} historyEnabled={state.settings.history} />
    {route.page === 'playground' && <main id="main" className="dashboard">
      <h1 className="sr-only">SQLVerse Playground</h1>
      <Summary schema={schema} state={state} />
      <div className="dashboard-grid">
        <Explorer schema={schema} status={status} busy={Boolean(busyId)}
          retry={() => { database.dispose(); void boot(false); }}
          insert={(name) => editorRef.current?.insert(name)}
          preview={(name) => execute({ sql: 'SELECT * FROM "' + name + '" LIMIT 20;', label: name + ' Preview', store: false })} />
        {workspace}
        <LearningSidebar state={state} chooseChallenge={chooseChallenge} sql={active.sql}
          navigate={(nextLevel) => { setLevel(nextLevel); navigate('learn'); }} />
      </div>
    </main>}
    {route.page === 'learn' && <Learn state={state} level={level} setLevel={setLevel} tryLesson={(item) => openSql(item.sql)}
      complete={(id) => setState((current) => ({ ...current, completed: [...new Set([...current.completed, id])] }))} />}
    {route.page === 'challenges' && (challenge
      ? <main id="main" className="subpage challenge-grid">
        <ChallengeBrief item={challenge} schema={schema} insert={(name) => editorRef.current?.insert(name)}
          back={() => navigate('challenges')} solved={state.solved.includes(challenge.id)} />
        {workspace}
      </main>
      : <ChallengeCatalog state={state} choose={chooseChallenge} level={challengeLevel} setLevel={setChallengeLevel} />)}
    {route.page === 'history' && <History state={state} reopen={openSql} copy={copy}
      remove={(id) => setState((current) => ({ ...current, history: current.history.filter((item) => item.id !== id) }))}
      clear={() => { if (window.confirm('Clear all saved query history?')) setState((current) => ({ ...current, history: [] })); }} />}
    {route.page === 'settings' && <Settings state={state}
      setting={(key, value) => setState((current) => ({ ...current, settings: { ...current.settings, [key]: value },
        history: key === 'history' && !value ? [] : current.history }))}
      resetProgress={() => { if (window.confirm('Reset all completed lessons and challenge progress?')) setState((current) => ({ ...current, completed: [], attempted: [], solved: [] })); }}
      clearData={() => { if (window.confirm('Clear this browser’s saved history, learning progress, and settings?')) setState(newState()); }} />}
    <div className={toast ? 'toast visible' : 'toast'} role="status" aria-live="polite">{toast}</div>
  </div>;
}
