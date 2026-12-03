# SQLVerse design and architecture

## Dashboard

The approved reference guides the three-column desktop layout. The database explorer occupies the left rail, the editor and results stack occupy the center, and lessons, a featured challenge, and tips occupy the right rail. The header uses local hash navigation. Blue glass panels, gold syntax, a green Run Query button, an orange challenge button, and static edge lighting carry through the interface.

The screenshot’s sample counters and progress values are replaced by live values. The current sample uses normalized department IDs, so the starter SQL joins two tables. The local session badge links to Settings. The featured prompt uses the top-three-departments challenge from the reference. On smaller screens, the editor and results appear first, followed by the explorer and learning panels. Result tables scroll inside their panel.

Keyboard users can skip to the main content, navigate every control, and run the editor with Ctrl/⌘ + Enter. When Tab is used for indentation, Escape followed by Tab moves focus out of the editor. Buttons, progress bars, status messages, and table sort states have accessible names or native semantics. Motion is suppressed when reduced motion is requested.

## Database lifecycle

Vite emits the single-threaded DuckDB-Wasm exception-handling worker and main WASM image as local assets. Startup loads the matching signed JSON parser extension from the same origin, checks that parsing works, seeds a disposable in-memory database, and reads column and constraint metadata from DuckDB. All four row counts come from SQL.

One shared session handles initialization. A query and its challenge reference use separate connections, closed when finished. A timeout or worker failure discards the session. The app starts a fresh worker and reseeds the data before execution resumes. Normal page exit terminates the worker. The preloaded starter result and table previews are separate from the user-initiated history and query counter.

The DuckDB npm package is pinned to `1.32.0`, which reports engine version `v1.4.3`. The bundled signed JSON extension targets `wasm_eh`. Its SHA-256 is `B997276C8E15CC3EBDEDA340D73D15DC1C4F4755AD281280451CB0A2F79302E9`. The source URL and license cover the vendored artifact. [Official extension binary](https://extensions.duckdb.org/v1.4.3/wasm_eh/json.duckdb_extension.wasm) · [DuckDB license](public/extensions/DUCKDB-LICENSE.txt) · [DuckDB-Wasm extension documentation](https://duckdb.org/docs/current/clients/wasm/extensions)

## Schema

| Table | DuckDB columns |
| --- | --- |
| employees | `emp_id INTEGER` primary key, `name VARCHAR`, `department_id INTEGER` referencing departments, `salary INTEGER`, `join_date DATE`, `city VARCHAR` |
| departments | `department_id INTEGER` primary key, `department_name VARCHAR`, `location VARCHAR` |
| customers | `customer_id INTEGER` primary key, `customer_name VARCHAR`, `city VARCHAR`, `segment VARCHAR`, `signup_date DATE` |
| orders | `order_id INTEGER` primary key, `customer_id INTEGER` referencing customers, `order_date DATE`, `amount DECIMAL(12,2)`, `status VARCHAR` |

Every column is required. The dataset checks that salary and order amount are positive. Monthly employee salaries and order amounts use INR.

## Supported SQL and resource controls

A prepared statement passes the user’s SQL to DuckDB’s `json_serialize_sql` as a bound string. SQLVerse inspects the resulting AST and permits one SELECT expression tree, supported set operations, and nonrecursive CTEs. The checks walk nested expressions and subqueries, validate CTE scope, restrict FROM sources to the four sample tables and local derived relations, and allow-list known scalar, aggregate, and window functions. The original SQL runs through the same DuckDB engine that parsed it.

DDL, writes, settings, arbitrary table functions, filesystem paths, external catalogs, extension operations, and recursive CTEs fall outside the policy. After loading its bundled signed parser, the engine disables external access and extension autoload/install and locks the configuration before the seed is used. The deployment adds a same-origin connection policy.

| Control | Behavior |
| --- | --- |
| SQL input | 16,000 characters |
| Query concurrency | One user operation at a time |
| Startup deadline | 45 seconds |
| Query deadline | 8 seconds across parsing, execution, capture, and challenge evaluation |
| DuckDB buffer manager | 128 MB configured limit |
| Result capture | Up to 500 rows and 128 columns |

The result cap limits table rendering and exported records. Queries may still scan, sort, join, or allocate over many more rows. The buffer manager setting covers only some allocations and JavaScript/Arrow allocations also consume memory. Worker termination bounds the app’s wait, but a browser may throttle timers or terminate a resource-heavy tab. SQLVerse is a learning playground and does not provide a security boundary for arbitrary untrusted SQL.

## Result and progress semantics

- Result rows come from DuckDB’s Arrow stream. Big integers remain BigInts internally, exact decimals use strings with their scale, and dates and timestamps are shown in ISO form. The UI displays NULL and empty strings distinctly. Salary columns are formatted in INR when representable at the shown precision.
- CSV writes raw values with standard escaping. NULL is an unquoted empty field and an empty string is a quoted empty field. Use a text import for result values that begin with spreadsheet formula characters. JSON keeps positional rows and column metadata so duplicate column names survive. It writes exact decimals, big integers, and non-finite floats as strings.
- Charts show up to 30 captured rows. A numeric column is required. Chart coordinates use JavaScript numbers. Pie values must be finite, nonnegative, and have a positive total.
- Challenge grading checks output aliases, column order, row count, typed values, and NULL. Unordered challenges compare row multiplicities. Ordered challenges compare at matching row positions. Exact numbers compare as scaled integers. Floating-point values permit the larger of `1e-8` and eight machine epsilons times the expected magnitude.
- Each difficulty’s progress combines completed lessons and solved challenges in that tier. Attempts are counted by distinct challenge. Lesson completion is explicit. The browser stores up to 50 recent manual queries when history is enabled.

## Privacy and compatibility

The application has no account, server database, analytics, or runtime CDN dependency. Query text stays with the local application and its worker. Changes to browser history, progress, and settings are scoped to the site’s origin. Result cells render as text.

The current browser bundle requires WASM exception handling. Older browsers and constrained devices may fail to start the engine or run large queries. The UI then offers a restart or browser compatibility message. The production bundle was validated with Chromium; compatibility with other browser engines has not been tested.
