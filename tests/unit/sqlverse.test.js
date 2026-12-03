import assert from 'node:assert/strict';
import test from 'node:test';
import { CHALLENGES, LESSONS } from '../../src/data.js';
import { createEngine } from '../../src/engine-core.js';
import { MAX_SQL_LENGTH, validateAst, validateInput } from '../../src/policy.js';
import { cellText, compareCells, exportCsv, exportJson, grade } from '../../src/results.js';
import { HISTORY_LIMIT, newState, progressAt, readState, recordAttempt, recordQuery, STORAGE_KEY } from '../../src/storage.js';

const column = (name, kind = 'other', type = 'Utf8') => ({ name, kind, type });
const result = (columns, rows, truncated = false) => ({ columns, rows, truncated });
const numeric = column('amount', 'exact', 'Decimal[22e+4]');
const text = column('label');
const record = { id: '1', status: 'success', sql: 'SELECT 1;', timestamp: '2026-01-02T00:00:00.000Z', duration: 20 };
const ast = (node) => ({ error: false, statements: [{ node }] });
const select = (source, extra = {}) => ({ type: 'SELECT_NODE', from_table: source, ...extra });
const baseTable = (table_name) => ({ type: 'BASE_TABLE', table_name });

test('validates one parsed read-only SELECT', () => {
  assert.doesNotThrow(() => validateAst(ast(select(baseTable('employees')))));
  assert.throws(() => validateAst({ statements: [select(), select()] }), /one SELECT/i);
  assert.throws(() => validateAst(ast({ type: 'RECURSIVE_CTE_NODE' })), /unsupported|outside/i);
});
test('validates nested CTE sources in their own scope', () => {
  const cte = { map: [{ key: 'staff', value: { query: { node: select(baseTable('employees')) } } }] };
  assert.doesNotThrow(() => validateAst(ast(select(baseTable('staff'), { cte_map: cte }))));
  assert.throws(() => validateAst(ast(select(baseTable('staff')))), /not found/i);
  assert.throws(() => validateAst(ast(select(baseTable('staff'), { cte_map: { map: [{ key: 'staff', value: { query: { node: select(baseTable('staff')) } } }] } }))), /not found/i);
});
test('rejects unsupported sources and functions inside expression subqueries', () => {
  const node = select(baseTable('employees'), { select_list: [{ class: 'SUBQUERY', subquery: { node: select({ type: 'TABLE_FUNCTION' }) } }] });
  assert.throws(() => validateAst(ast(node)), /table functions/i);
  assert.throws(() => validateAst(ast(select(baseTable('employees'), { select_list: [{ class: 'FUNCTION', function_name: 'read_text' }] }))), /unavailable/i);
});
test('rejects empty, null-character, and oversized query input', () => {
  assert.throws(() => validateInput('  \n  '), /enter a sql query/i);
  assert.throws(() => validateInput('select\0 1'), /null character/i);
  assert.throws(() => validateInput('x'.repeat(MAX_SQL_LENGTH + 1)), /16,000/i);
});
test('CSV quotes fields, multiline text, and empty strings while preserving exact numerics', () => {
  const data = result([text, numeric], [['a,"b"\nc', '999999999999999.9999'], ['', null]]);
  assert.equal(exportCsv(data), '"label","amount"\r\n"a,""b""\nc","999999999999999.9999"\r\n"",\r\n');
});
test('JSON retains column order, duplicate names, booleans, NULL and large integer strings', () => {
  const data = result([text, text, column('n', 'exact', 'Int64')], [[true, null, 9007199254740993n]], true);
  const json = JSON.parse(exportJson(data));
  assert.deepEqual(json.columns.map(({ name }) => name), ['label', 'label', 'n']);
  assert.deepEqual(json.rows, [[true, null, '9007199254740993']]);
  assert.equal(json.truncated, true);
});
test('cell display distinguishes NULL and empty strings', () => {
  assert.equal(cellText(null), 'NULL');
  assert.equal(cellText(''), '');
  assert.equal(cellText(false), 'false');
});
test('result sorting compares exact decimals and integers without a double conversion', () => {
  assert.equal(compareCells('9007199254740992', '9007199254740993', 'exact'), -1);
  assert.equal(compareCells('5000.10000', '5000.1', 'exact'), 0);
  assert.equal(compareCells('-2.02', '-2.10', 'exact'), 1);
});
test('challenge grading verifies aliases, length, and typed values', () => {
  const spec = { columns: ['label', 'amount'] };
  const expected = result([text, numeric], [[null, '9007199254740993']]);
  assert.equal(grade(result([text, numeric], [[null, '9007199254740993.00']]), expected, spec).solved, true);
  assert.equal(grade(result([text, numeric], [['', '9007199254740993']]), expected, spec).solved, false);
  assert.equal(grade(result([text, numeric], [[null, '9007199254740992']]), expected, spec).solved, false);
  assert.equal(grade(result([text, column('other')], expected.rows), expected, spec).solved, false);
  assert.equal(grade(result([text, numeric], expected.rows, true), expected, spec).solved, false);
});
test('challenge grading respects required order and duplicate-row multiplicity', () => {
  const expected = result([text], [['A'], ['B'], ['B']]);
  const reordered = result([text], [['B'], ['A'], ['B']]);
  assert.equal(grade(reordered, expected, { columns: ['label'], ordered: false }).solved, true);
  assert.equal(grade(reordered, expected, { columns: ['label'], ordered: true }).solved, false);
  assert.equal(grade(result([text], [['A'], ['A'], ['B']]), expected, { columns: ['label'] }).solved, false);
});
test('challenge floats handle rounding error without accepting whole-unit differences', () => {
  const columns = [column('avg', 'float', 'Float64')];
  const expected = result(columns, [[.3], [128500]]);
  assert.equal(grade(result(columns, [[.1 + .2], [128500]]), expected, { columns: ['avg'] }).solved, true);
  assert.equal(grade(result(columns, [[.3], [128501]]), expected, { columns: ['avg'] }).solved, false);
});
test('learning progress uses real completed lessons and unique challenge activity', () => {
  let state = newState();
  assert.equal(progressAt(state, 'Beginner'), 0);
  state = { ...state, completed: [LESSONS[0].id] };
  state = recordAttempt(state, CHALLENGES[0].id, false);
  assert.equal(progressAt(state, 'Beginner'), 9);
  state = recordAttempt(recordAttempt(state, CHALLENGES[0].id, true), CHALLENGES[0].id, true);
  assert.equal(progressAt(state, 'Beginner'), 18);
  assert.equal(state.attempted.length, 1);
  assert.equal(state.solved.length, 1);
});
test('reading saved progress validates settings, history, and known lesson IDs', () => {
  const state = readState({ localStorage: { getItem(key) {
    assert.equal(key, STORAGE_KEY);
    return JSON.stringify({ completed: [LESSONS[0].id, LESSONS[0].id, 'unknown'], queries: -1,
      settings: { pageSize: 25, fontSize: 100 }, history: [record, {}, null] });
  } } });
  assert.deepEqual(state.completed, [LESSONS[0].id]);
  assert.equal(state.settings.pageSize, 25);
  assert.equal(state.settings.fontSize, 17);
  assert.equal(state.queries, 0);
  assert.deepEqual(state.history, [record]);
  assert.deepEqual(readState({ get localStorage() { throw new Error('unavailable'); } }), newState());
});
test('history is capped and history-off still counts executed queries', () => {
  let state = newState();
  for (let i = 0; i < HISTORY_LIMIT + 3; i += 1) state = recordQuery(state, { ...record, id: String(i) }, true);
  assert.equal(state.history.length, HISTORY_LIMIT);
  assert.equal(state.history[0].id, String(HISTORY_LIMIT + 2));
  state.settings.history = false;
  state = recordQuery(state, record, false);
  assert.deepEqual(state.history, []);
  assert.equal(state.queries, HISTORY_LIMIT + 3);
});

function mockSession({ stall = false, fail = false } = {}) {
  let stopped = 0;
  let reject;
  const failure = new Promise((_, rejectFailure) => { reject = rejectFailure; });
  failure.catch(() => {});
  return {
    failure,
    load: async () => { if (fail) throw new Error('failed boot'); return ['schema']; },
    stop: () => { stopped += 1; },
    get stopped() { return stopped; },
    fail: reject,
    connect: async () => ({
      close: async () => {},
      prepare: async () => ({
        query: async () => ({ get: () => ({ parsed: JSON.stringify(ast(select({ type: 'EMPTY' }))) }) }),
        close: async () => {},
      }),
      send: async () => {
        if (stall) await new Promise(() => {});
        return { open: async () => {}, schema: { fields: [] }, async *[Symbol.asyncIterator]() {} };
      },
    }),
  };
}

test('database initialization shares one session and can retry a startup failure', async () => {
  const fail = mockSession({ fail: true });
  const ok = mockSession();
  const sessions = [fail, ok];
  const engine = createEngine(() => sessions.shift());
  const pending = engine.init();
  assert.equal(engine.init(), pending);
  await assert.rejects(pending, /failed boot/);
  assert.equal(fail.stopped, 1);
  assert.deepEqual(await engine.init(), ['schema']);
  engine.dispose();
  assert.equal(ok.stopped, 1);
});
test('query timeout disposes a blocked session and the next query starts fresh', async () => {
  const blocked = mockSession({ stall: true });
  const active = mockSession();
  const sessions = [blocked, active];
  const engine = createEngine(() => sessions.shift(), { queryTime: 20 });
  const running = engine.run('SELECT 1');
  await assert.rejects(engine.run('SELECT 2'), /already running/i);
  await assert.rejects(running, /time limit/i);
  assert.equal(blocked.stopped, 1);
  assert.deepEqual((await engine.run('SELECT 3')).rows, []);
  engine.dispose();
});
