import { CHALLENGES, LESSONS } from './data.js';

export const STORAGE_KEY = 'sqlverse.v1';
export const HISTORY_LIMIT = 50;
export const DEFAULT_SETTINGS = { fontSize: 17, wrap: true, history: true, pageSize: 10 };
export const newState = () => ({ settings: { ...DEFAULT_SETTINGS }, completed: [], attempted: [], solved: [], queries: 0, history: [] });

export function readState(browser) {
  const fallback = newState();
  try {
    const saved = JSON.parse(browser.localStorage.getItem(STORAGE_KEY));
    if (!saved || typeof saved !== 'object') return fallback;
    const settings = saved.settings ?? {};
    return {
      settings: {
        fontSize: [14, 15, 16, 17, 18, 20, 22].includes(settings.fontSize) ? settings.fontSize : DEFAULT_SETTINGS.fontSize,
        wrap: typeof settings.wrap === 'boolean' ? settings.wrap : DEFAULT_SETTINGS.wrap,
        history: settings.history !== false,
        pageSize: [10, 20, 25, 50].includes(settings.pageSize) ? settings.pageSize : DEFAULT_SETTINGS.pageSize,
      },
      completed: validIds(saved.completed, LESSONS),
      attempted: validIds(saved.attempted, CHALLENGES),
      solved: validIds(saved.solved, CHALLENGES),
      queries: Number.isSafeInteger(saved.queries) && saved.queries >= 0 ? saved.queries : 0,
      history: settings.history === false || !Array.isArray(saved.history) ? [] : saved.history.filter((entry) =>
        typeof entry?.id === 'string' && typeof entry.sql === 'string' &&
        typeof entry.timestamp === 'string' && Number.isFinite(Date.parse(entry.timestamp)) &&
        ['success', 'error'].includes(entry.status)).slice(0, HISTORY_LIMIT),
    };
  } catch {
    return fallback;
  }
}

function validIds(source, catalog) {
  return Array.isArray(source) ? [...new Set(source.filter((id) => catalog.some((item) => item.id === id)))] : [];
}

export function progressAt(state, level) {
  const lessonItems = LESSONS.filter((item) => item.level === level);
  const challenges = CHALLENGES.filter((item) => item.level === level);
  const completed = lessonItems.filter((item) => state.completed.includes(item.id)).length;
  const solved = challenges.filter((item) => state.solved.includes(item.id)).length;
  return Math.round((completed + solved) / (lessonItems.length + challenges.length) * 100);
}

export function recordAttempt(state, id, solved) {
  return {
    ...state,
    attempted: [...new Set([...state.attempted, id])],
    solved: solved ? [...new Set([...state.solved, id])] : state.solved,
  };
}

export function recordQuery(state, entry, ran) {
  return {
    ...state,
    queries: state.queries + Number(ran),
    history: state.settings.history ? [entry, ...state.history].slice(0, HISTORY_LIMIT) : [],
  };
}
