# SQLVerse

**Interactive SQL Playground & Learning Studio · Project #010**

Write SQL, explore a fictional Indian business dataset, and practice from the same browser workspace. DuckDB-Wasm runs every query against an in-memory database. SQLVerse uses React, Vite, JavaScript, Tailwind CSS, CodeMirror 6, Apache ECharts, Node’s test runner, and Playwright.

![SQLVerse desktop playground showing the employee schema, a department salary query, and real query results](docs/screenshots/playground-desktop.png)

[Mobile screenshot](docs/screenshots/playground-mobile.png) · [Design and architecture](DESIGN.md) · [Testing](TESTING.md) · [Deployment](DEPLOYMENT.md)

## Run locally

Use Node.js 22.13 or later in the 22.x line, or Node.js 24 or later.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The starter query joins employees to departments and calculates the average monthly salary per department in INR. Use **Run Query** or **Ctrl/⌘ + Enter** to execute your changes.

## Explore and practice

- Inspect the live schema and primary keys, search for a table or column, preview records, or insert an identifier into the active editor.
- Open up to eight query tabs. Copy SQL, undo edits, reset the starter query, and resize the editor.
- Sort and paginate query results, copy a cell, export CSV or JSON, and make bar, line, or pie charts from compatible columns.
- Work through 21 lessons across Beginner, Intermediate, and Advanced. **Try It** loads an example into the editor. **Mark complete** records explicit lesson completion.
- Try 12 challenges. Submission runs the solution and compares its rows with the result of a separate reference query.
- Reopen recent queries from History. Settings control query history, editor wrapping and font size, result page size, and local resets.

## Fictional practice data

| Table | Rows | Key and columns |
| --- | ---: | --- |
| employees | 48 | **emp_id** · name, department_id, salary, join_date, city |
| departments | 4 | **department_id** · department_name, location |
| customers | 32 | **customer_id** · customer_name, city, segment, signup_date |
| orders | 96 | **order_id** · customer_id, order_date, amount, status |

Employees belong to departments through `department_id`. Orders belong to customers through `customer_id`. Employee salaries represent fictional monthly pay in INR. Customer and employee names are fictional examples.

## SQL support and local data

SQLVerse accepts one read-only DuckDB `SELECT` at a time, with sample-table joins, aggregations, subqueries, nonrecursive CTEs, set operations, and window functions. The query policy limits functions and data sources. Query text, results, and exports stay in the browser. The last 50 history entries, learning progress, settings, and user query count are stored locally. Turn off history in Settings to remove its saved entries.

Use a browser with Web Workers and WebAssembly exception handling. The engine downloads its bundled assets on first load. Results capture up to 500 rows. Browser limits still apply, and the application is designed for learning with a fictional database. See [Design and architecture](DESIGN.md) for SQL policy details, export behavior, and environment limitations.

## Production and tests

```sh
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

The build writes static files into `dist`. Use `npm run preview` to try the build locally. Vercel can build the repository using the checked-in configuration. [Deployment instructions](DEPLOYMENT.md)
