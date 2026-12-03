import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { CHALLENGES, DAILY_CHALLENGE, LESSONS, STARTER_SQL } from '../../src/data.js';

const results = (page) => page.getByRole('region', { name: 'Query Results' });
const run = (page) => page.getByRole('button', { name: 'Run Query', exact: true });
const sqlEditor = (page) => page.getByRole('textbox', { name: /SQL editor/ });
const nav = (page) => page.getByRole('navigation', { name: 'Primary navigation' });

async function ready(page, path = '/') {
  await page.goto(path);
  await expect(run(page)).toBeEnabled();
}

async function typeSql(page, sql) {
  await sqlEditor(page).click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(sql);
}

async function query(page, sql) {
  await typeSql(page, sql);
  await run(page).click();
  await expect(run(page)).toBeEnabled();
}

test('production assets, real schema metadata, starter query, and explorer preview', async ({ page }) => {
  const assets = [];
  const outside = [];
  page.on('response', (response) => {
    if (/\.wasm$|duckdb-browser-eh\.worker-/.test(response.url())) assets.push({ url: response.url(), status: response.status(), type: response.headers()['content-type'] });
  });
  page.on('request', (request) => {
    if (!request.url().startsWith('http://127.0.0.1:4173/')) outside.push(request.url());
  });
  await ready(page);
  await expect(results(page).getByText('Engineering')).toBeVisible();
  await expect(results(page).getByText('₹1,28,500')).toBeVisible();
  const explorer = page.getByRole('region', { name: 'Database Explorer' });
  await expect(explorer.getByRole('button', { name: 'Insert emp_id, primary key, INTEGER' })).toBeVisible();
  await expect(explorer.getByRole('button', { name: 'Insert department_id, INTEGER' })).toBeVisible();
  await expect(explorer.getByText('48 rows')).toBeVisible();
  await explorer.getByRole('searchbox').fill('order_date');
  await expect(explorer.getByRole('button', { name: 'Insert order_date, DATE' })).toBeVisible();
  await expect(explorer.getByRole('button', { name: /employees/ })).toHaveCount(0);
  await explorer.getByRole('searchbox').clear();
  await explorer.getByTitle('Preview employees').click();
  await expect(page.getByRole('region', { name: 'employees Preview' }).getByText('20 rows')).toBeVisible();
  await typeSql(page, 'SELECT ');
  await explorer.getByRole('button', { name: 'Insert emp_id, primary key, INTEGER' }).click();
  await expect(sqlEditor(page)).toContainText('SELECT emp_id');
  expect(outside).toEqual([]);
  expect(assets.filter(({ status }) => status === 200)).toHaveLength(3);
  expect(assets.filter(({ type }) => type?.includes('application/wasm'))).toHaveLength(2);
});

test('SELECT, WHERE, ORDER BY, sorting, and result pagination', async ({ page }) => {
  await ready(page);
  await query(page, 'SELECT emp_id, salary FROM employees WHERE salary >= 60000 ORDER BY emp_id DESC;');
  await expect(results(page).getByText(/Rows 1–10 of/)).toBeVisible();
  await expect(results(page).getByRole('row').nth(1).getByRole('cell').nth(1)).toHaveText('48');
  await results(page).getByRole('button', { name: 'Next page' }).click();
  await expect(results(page).getByText(/Rows 11–20 of/)).toBeVisible();
  await results(page).getByRole('button', { name: 'emp_id', exact: true }).click();
  await expect(results(page).getByRole('row').nth(1).getByRole('cell').nth(1)).toHaveText('1');
});

test('the sample rows obey both foreign keys, unique IDs, and date and value constraints', async ({ page }) => {
  await ready(page);
  await query(page, `SELECT
    (SELECT COUNT(*) FROM employees e LEFT JOIN departments d ON e.department_id = d.department_id WHERE d.department_id IS NULL) +
    (SELECT COUNT(*) FROM orders o LEFT JOIN customers c ON o.customer_id = c.customer_id WHERE c.customer_id IS NULL) AS orphaned,
    (SELECT COUNT(*) - COUNT(DISTINCT emp_id) FROM employees) +
    (SELECT COUNT(*) - COUNT(DISTINCT order_id) FROM orders) +
    (SELECT COUNT(*) - COUNT(DISTINCT customer_id) FROM customers) +
    (SELECT COUNT(*) - COUNT(DISTINCT department_id) FROM departments) AS duplicates,
    (SELECT COUNT(*) FROM employees WHERE salary <= 0 OR join_date >= DATE '2026-01-01') +
    (SELECT COUNT(*) FROM orders WHERE amount <= 0 OR order_date < DATE '2025-01-01') AS invalid;`);
  const row = results(page).getByRole('row').nth(1);
  await expect(row.getByRole('cell')).toHaveText(['1', '0', '0', '0']);
  await query(page, 'SELECT d.department_name, COUNT(e.emp_id) AS staff FROM departments d JOIN employees e USING (department_id) GROUP BY d.department_name ORDER BY d.department_name;');
  await expect(results(page).getByRole('row').nth(1).getByRole('cell')).toHaveText(['1', 'Engineering', '12']);
});

test('CTEs, subqueries, ranking, and window functions use DuckDB', async ({ page }) => {
  await ready(page);
  await query(page, `WITH ranked AS (
    SELECT emp_id, department_id, ROW_NUMBER() OVER (PARTITION BY department_id ORDER BY salary DESC) AS pos
    FROM employees WHERE salary >= (SELECT MIN(salary) FROM employees)
  ) SELECT emp_id, pos FROM ranked WHERE pos = 1 ORDER BY department_id;`);
  await expect(results(page).getByRole('row').nth(1).getByRole('cell')).toHaveText(['1', '12', '1']);
  await expect(results(page).getByRole('row')).toHaveCount(5);
});

test('empty queries and SQL errors produce actionable feedback', async ({ page }) => {
  await ready(page);
  for (const [sql, error] of [
    ['', /enter a sql query/i],
    ['SELECT FROM;', /syntax error/i],
    ['SELECT * FROM misspelled;', /table "misspelled" was not found/i],
    ['SELECT imaginary_column FROM employees;', /imaginary_column/i],
    ['SELECT imaginary_function(1);', /function "imaginary_function" is unavailable/i],
    ["SELECT CAST('word' AS INTEGER);", /conversion error/i],
  ]) {
    if (sql) await query(page, sql);
    else { await page.getByRole('button', { name: 'Clear editor' }).click(); await run(page).click(); }
    await expect(results(page).getByRole('alert')).toContainText(error);
  }
  await query(page, 'SELECT * FROM employees WHERE FALSE;');
  await expect(results(page).getByText('This query returned zero rows.')).toBeVisible();
});

test('read-only policy rejects writes, stacked statements, external sources, and nested side effects', async ({ page }) => {
  const external = [];
  page.on('request', (request) => { if (!request.url().startsWith('http://127.0.0.1:4173/')) external.push(request.url()); });
  await ready(page);
  for (const [sql, error] of [
    ['DELETE FROM employees;', /read-only select/i],
    ['SELECT 1; SELECT 2;', /one select/i],
    ["SET memory_limit = '1GB';", /read-only select/i],
    ['INSTALL json;', /read-only select/i],
    ["SELECT * FROM read_csv('https://example.invalid/workshop.csv');", /table functions/i],
    ["SELECT (SELECT read_text('notes.txt'));", /function "read_text" is unavailable/i],
    ["WITH sample AS (SELECT * FROM 'workshop.csv') SELECT * FROM sample;", /table .* not found/i],
    ['SELECT * FROM information_schema.tables;', /sample database/i],
  ]) {
    await query(page, sql);
    await expect(results(page).getByRole('alert')).toContainText(error);
  }
  await query(page, "SELECT '; -- DROP' AS safe_literal, COUNT(*) AS employees FROM employees;");
  await expect(results(page).getByRole('row').nth(1).getByRole('cell')).toHaveText(['1', '; -- DROP', '48']);
  expect(external).toEqual([]);
});

test('CSV and JSON exports preserve booleans, NULL, dates, timestamps, and precise numbers', async ({ page }) => {
  await ready(page);
  await query(page, `SELECT NULL AS missing, '' AS empty_text, TRUE AS yes, FALSE AS no, DATE '2025-01-02' AS day,
    TIMESTAMP '2025-01-02 12:34:56.123456' AS stamp, 9007199254740993::BIGINT AS big,
    -999999999999999.9999::DECIMAL(22,4) AS exact_amount;`);
  await expect(results(page).getByRole('row').nth(1).getByRole('cell')).toHaveText([
    '1', 'NULL', '""', 'true', 'false', '2025-01-02', '2025-01-02T12:34:56.123456Z', '9007199254740993', '-999999999999999.9999',
  ]);
  for (const format of ['CSV', 'JSON']) {
    await page.locator('summary').filter({ hasText: 'Export' }).click();
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: format, exact: true }).click();
    const download = await pending;
    expect(download.suggestedFilename()).toBe('sqlverse-results.' + format.toLowerCase());
    const body = await readFile(await download.path(), 'utf8');
    if (format === 'CSV') expect(body.split('\r\n')[1]).toBe(',"","true","false","2025-01-02","2025-01-02T12:34:56.123456Z","9007199254740993","-999999999999999.9999"');
    else expect(JSON.parse(body).rows[0]).toEqual([null, '', true, false, '2025-01-02', '2025-01-02T12:34:56.123456Z', '9007199254740993', '-999999999999999.9999']);
  }
});

test('large results retain 500 rows and the connection releases the stream for the next query', async ({ page }) => {
  await ready(page);
  await query(page, 'SELECT a.emp_id, b.emp_id AS other FROM employees a CROSS JOIN employees b;');
  await expect(results(page).getByText('500+ rows')).toBeVisible();
  await expect(results(page).getByText(/first 500 rows captured/i)).toBeVisible();
  await expect(results(page).getByLabel('Current result page')).toHaveText('1 / 50');
  await query(page, 'SELECT COUNT(*) AS employee_count FROM employees;');
  await expect(results(page).getByRole('row').nth(1).getByRole('cell')).toHaveText(['1', '48']);
});

test('all three lesson levels, Try It, explicit completion, and persisted learning progress', async ({ page }) => {
  await ready(page);
  await nav(page).getByRole('link', { name: 'Learn SQL' }).click();
  await expect(page.getByRole('article')).toHaveCount(7);
  await page.getByRole('button', { name: /^Intermediate/ }).click();
  await expect(page.getByRole('article')).toHaveCount(7);
  await page.getByRole('button', { name: /^Advanced/ }).click();
  await expect(page.getByRole('article')).toHaveCount(7);
  const windows = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Window functions', exact: true }) });
  await windows.getByRole('button', { name: 'Mark complete' }).click();
  await windows.getByRole('button', { name: 'Try It' }).click();
  await expect(sqlEditor(page)).toContainText(/PARTITION BY department_id/);
  await run(page).click();
  await expect(results(page).getByText('48 rows')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('progressbar', { name: 'Advanced progress' })).toHaveAttribute('value', '9');
  await nav(page).getByRole('link', { name: 'Learn SQL' }).click();
  await expect(page.getByText('1 of 21 lessons completed')).toBeVisible();
});

test('challenge submissions verify actual results and persist attempts and solves', async ({ page }) => {
  await ready(page);
  await page.getByRole('button', { name: 'Solve Challenge' }).click();
  await expect(page.getByRole('heading', { name: DAILY_CHALLENGE.title })).toBeVisible();
  await typeSql(page, "SELECT 'Engineering' AS department, 128500 AS avg_salary;");
  await page.getByRole('button', { name: 'Submit Solution' }).click();
  await expect(page.getByText('Check the number of returned rows.')).toBeVisible();
  await typeSql(page, DAILY_CHALLENGE.reference.replace('ORDER BY avg_salary DESC', 'ORDER BY avg_salary ASC'));
  await page.getByRole('button', { name: 'Submit Solution' }).click();
  await expect(page.getByText('Check the result values and sorting.')).toBeVisible();
  await typeSql(page, STARTER_SQL.replace('ORDER BY avg_salary DESC;', 'ORDER BY avg_salary DESC LIMIT 3;'));
  await page.getByRole('button', { name: 'Submit Solution' }).click();
  await expect(page.getByText('Challenge solved. Your results match.')).toBeVisible();
  await nav(page).getByRole('link', { name: 'Challenges' }).click();
  await expect(page.getByRole('article')).toHaveCount(12);
  await expect(page.getByText('1 attempted · 1 of 12 solved')).toBeVisible();
  await page.reload();
  await expect(page.getByText('1 attempted · 1 of 12 solved')).toBeVisible();
});

test('every lesson example executes on the production engine', async ({ page }) => {
  await ready(page);
  for (const lesson of LESSONS) {
    await query(page, lesson.sql);
    await expect(results(page).getByText(/Executed in \d+ms/), lesson.topic).toBeVisible();
  }
});

test('every challenge reference produces a valid graded submission', async ({ page }) => {
  await ready(page);
  await nav(page).getByRole('link', { name: 'Challenges' }).click();
  for (const item of CHALLENGES) {
    const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: item.title, exact: true }) });
    await card.getByRole('button', { name: 'Open Challenge' }).click();
    await typeSql(page, item.reference);
    await page.getByRole('button', { name: 'Submit Solution' }).click();
    await expect(page.getByText('Challenge solved. Your results match.'), item.title).toBeVisible();
    await page.getByRole('button', { name: 'All challenges' }).click();
  }
  await expect(page.getByText('12 attempted · 12 of 12 solved')).toBeVisible();
});

test('history can reopen, copy, remove a record, and clear with confirmation', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await ready(page);
  await query(page, 'SELECT 17 AS n;');
  await query(page, 'SELECT 23 AS n;');
  await nav(page).getByRole('link', { name: 'History' }).click();
  await expect(page.getByRole('article')).toHaveCount(2);
  const newest = page.getByRole('article').first();
  await newest.getByRole('button', { name: 'Copy SQL' }).click();
  await expect(page.getByText('SQL copied')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('SELECT 23 AS n;');
  await newest.getByRole('button', { name: 'Reopen' }).click();
  await expect(sqlEditor(page)).toContainText('SELECT 23 AS n;');
  await nav(page).getByRole('link', { name: 'History' }).click();
  await page.getByRole('article').first().getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('article')).toHaveCount(1);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Clear history' }).click();
  await expect(page.getByText('No queries saved yet')).toBeVisible();
});

test('settings apply to the editor and result paging and persist on reload', async ({ page }) => {
  await ready(page);
  await query(page, 'SELECT * FROM employees;');
  await nav(page).getByRole('link', { name: 'Settings' }).click();
  await page.getByLabel('Editor font size').selectOption('20');
  await page.getByLabel('Wrap long SQL lines').uncheck();
  await page.getByLabel('Result rows per page').selectOption('25');
  await page.getByLabel('Save query history').uncheck();
  await page.reload();
  await expect(page.getByLabel('Editor font size')).toHaveValue('20');
  await expect(page.getByLabel('Wrap long SQL lines')).not.toBeChecked();
  await expect(page.getByLabel('Save query history')).not.toBeChecked();
  await nav(page).getByRole('link', { name: 'Playground' }).click();
  await expect(page.locator('.cm-editor')).toHaveCSS('font-size', '20px');
  await expect(sqlEditor(page)).not.toHaveClass(/cm-lineWrapping/);
  await query(page, 'SELECT * FROM employees;');
  await expect(results(page).getByText('Rows 1–25 of 48')).toBeVisible();
  await nav(page).getByRole('link', { name: 'History' }).click();
  await expect(page.getByRole('heading', { name: 'Query history is turned off' })).toBeVisible();
});

test('editor tabs, reset, undo, keyboard execution, and resize remain usable', async ({ page }) => {
  await ready(page);
  await page.getByRole('button', { name: 'New query tab' }).click();
  await expect(sqlEditor(page)).toHaveText('');
  await typeSql(page, 'SELECT 13 AS keyboard_result;');
  await sqlEditor(page).press('ControlOrMeta+Enter');
  await expect(results(page).getByRole('button', { name: 'Copy keyboard_result: 13' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear editor' }).click();
  await sqlEditor(page).press('ControlOrMeta+z');
  await expect(sqlEditor(page)).toContainText('SELECT 13');
  await page.getByRole('button', { name: 'Reset query' }).click();
  await expect(sqlEditor(page)).toContainText('JOIN departments');
  await page.getByRole('button', { name: 'Expand editor' }).click();
  await expect(page.locator('.editor-host')).toHaveClass(/editor-tall/);
  await page.getByRole('button', { name: 'Close query-2.sql' }).click();
  await expect(page.getByRole('button', { name: 'query.sql', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('bar, line, and pie charts render from the actual starter results', async ({ page }) => {
  await ready(page);
  await results(page).getByRole('button', { name: 'Chart' }).click();
  await expect(page.getByRole('region', { name: 'Result visualization' })).toBeVisible();
  await expect(page.locator('.chart-host canvas')).toBeVisible();
  await page.getByLabel('Chart type').selectOption('line');
  await expect(page.getByLabel('Chart type')).toHaveValue('line');
  await page.getByLabel('Chart type').selectOption('pie');
  await expect(page.locator('.chart-host canvas')).toBeVisible();
});

test('an interrupted startup asset request can be retried', async ({ page }) => {
  const extension = '**/json.duckdb_extension.wasm';
  await page.route(extension, (route) => route.abort('failed'), { times: 1 });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Retry database' })).toBeVisible();
  await page.getByRole('button', { name: 'Retry database' }).click();
  await expect(run(page)).toBeEnabled();
  await query(page, STARTER_SQL);
  await expect(results(page).getByText('Engineering')).toBeVisible();
});

test('a failed worker restarts with a clean and usable sample dataset', async ({ page }) => {
  await page.addInitScript(() => {
    const Original = window.Worker;
    window.sqlverseTestWorkers = [];
    window.Worker = class extends Original {
      constructor(...args) {
        super(...args);
        if (String(args[0]).includes('duckdb-browser')) window.sqlverseTestWorkers.push(this);
      }
    };
  });
  await ready(page);
  await page.evaluate(() => {
    const worker = window.sqlverseTestWorkers[0];
    worker.terminate();
    worker.dispatchEvent(new Event('error'));
  });
  await query(page, 'SELECT COUNT(*) AS employees FROM employees;');
  await expect(results(page).getByRole('alert')).toContainText(/worker disconnected/i);
  await query(page, 'SELECT COUNT(*) AS employees FROM employees;');
  await expect(results(page).getByRole('row').nth(1).getByRole('cell')).toHaveText(['1', '48']);
  expect(await page.evaluate(() => window.sqlverseTestWorkers.length)).toBe(2);
});

for (const [width, height] of [[1920, 1080], [1600, 900], [1366, 768], [390, 844], [320, 700]]) {
  test(`responsive dashboard and navigation at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await ready(page);
    await expect(results(page).getByText('Engineering')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    const explorer = await page.getByRole('region', { name: 'Database Explorer' }).boundingBox();
    const editor = await page.getByRole('region', { name: 'SQL workspace' }).boundingBox();
    if (width >= 1366) expect(editor.x).toBeGreaterThan(explorer.x + explorer.width);
    else expect(editor.y + editor.height).toBeLessThan(explorer.y);
    if (width === 1600 || width === 390) await page.screenshot({
      path: 'docs/screenshots/playground-' + (width === 1600 ? 'desktop' : 'mobile') + '.png',
      fullPage: true, animations: 'disabled',
    });
    await nav(page).getByRole('link', { name: 'Settings' }).click();
    await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });
}
