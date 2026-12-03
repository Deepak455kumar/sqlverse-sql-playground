import { SEED_SQL, TABLES } from './data.js';
import { grade, ROW_LIMIT, serializeTable } from './results.js';
import { QueryError, validateAst, validateInput } from './policy.js';

export const ENGINE_CONFIG = {
  maximumThreads: 1,
  allowUnsignedExtensions: false,
  arrowLosslessConversion: false,
  query: { castBigIntToDouble: false, castTimestampToDate: false, castDecimalToDouble: false },
};

export async function readSchema(connection) {
  const metadata = await connection.query(`SELECT c.table_name, c.column_name, c.data_type,
    EXISTS (
      SELECT 1 FROM duckdb_constraints() k
      WHERE k.schema_name = c.table_schema AND k.table_name = c.table_name
      AND k.constraint_type = 'PRIMARY KEY' AND list_contains(k.constraint_column_names, c.column_name)
    ) AS primary_key
    FROM information_schema.columns c WHERE c.table_schema = 'main' AND c.table_catalog = 'memory'
    ORDER BY c.table_name, c.ordinal_position`);
  const columns = Array.from(metadata, (row) => row.toJSON());
  return Promise.all(TABLES.filter((name) => columns.some((column) => column.table_name === name)).map(async (name) => {
    const counts = await connection.query('SELECT COUNT(*) AS total FROM "' + name + '"');
    return {
      name, count: Number(counts.get(0).total),
      columns: columns.filter((column) => column.table_name === name).map((column) =>
        ({ name: column.column_name, type: column.data_type, primary: column.primary_key })),
    };
  }));
}

export async function initializeConnection(connection, extensionRepository) {
  const safeUrl = extensionRepository.replaceAll("'", "''");
  await connection.query(`SET custom_extension_repository = '${safeUrl}';
    SET autoinstall_known_extensions = false;
    SET autoload_known_extensions = false;
    LOAD json;
    SET enable_external_access = false;
    SET memory_limit = '128MB';
    SET lock_configuration = true;`);
  await connection.query(SEED_SQL);
  await allowedSql(connection, 'SELECT 1');
  return readSchema(connection);
}

async function allowedSql(connection, sql) {
  validateInput(sql);
  const parser = await connection.prepare('SELECT json_serialize_sql(CAST(? AS VARCHAR)) AS parsed');
  try {
    const result = await parser.query(sql);
    validateAst(JSON.parse(result.get(0).parsed));
  } finally {
    await parser.close();
  }
}

async function capture(connection, sql) {
  const reader = await connection.send(sql, true);
  if (!reader) throw new QueryError('The database worker disconnected. Run the query again.', 'worker');
  await reader.open();
  if (reader.schema.fields.length > 128) throw new QueryError('Select at most 128 result columns.', 'limit');
  const result = serializeTable({ schema: reader.schema, numRows: 0, getChildAt: () => null });
  for await (const batch of reader) {
    const part = serializeTable(batch, ROW_LIMIT - result.rows.length);
    result.rows.push(...part.rows);
    if (part.truncated) {
      result.truncated = true;
      break;
    }
  }
  return result;
}

function workerError(message) {
  return new QueryError(message, 'worker');
}

async function protect(promise, failure, limit, message) {
  let timer;
  try {
    return await Promise.race([promise, failure, new Promise((_, reject) => {
      timer = setTimeout(() => reject(workerError(message)), limit);
    })]);
  } finally {
    clearTimeout(timer);
  }
}

export function createEngine(openSession, { startTime = 45000, queryTime = 8000 } = {}) {
  let session;
  let ready;
  let executing = false;

  function dispose() {
    const previous = session;
    session = undefined;
    ready = undefined;
    previous?.stop();
  }

  function init() {
    if (ready) return ready;
    let next;
    try {
      next = openSession();
      session = next;
      ready = protect(next.load(), next.failure, startTime, 'Database startup timed out. Try restarting the engine.')
        .catch((error) => {
          if (session === next) dispose();
          throw error;
        });
      return ready;
    } catch (error) {
      dispose();
      return Promise.reject(error);
    }
  }

  async function run(sql, challenge) {
    validateInput(sql);
    if (executing) throw new QueryError('A query is already running.', 'busy');
    executing = true;
    let current;
    let ran = false;
    let started;
    try {
      await init();
      current = session;
      started = performance.now();
      return await protect((async () => {
        const connection = await current.connect();
        try {
          await allowedSql(connection, sql);
          ran = true;
          const result = await capture(connection, sql);
          return { ...result, duration: performance.now() - started };
        } finally {
          if (session === current) await connection.close();
        }
      })().then(async (result) => {
        if (!challenge) return result;
        const referenceConnection = await current.connect();
        try {
          const reference = await capture(referenceConnection, challenge.reference);
          return { ...result, verdict: grade(result, reference, challenge) };
        } finally {
          if (session === current) await referenceConnection.close();
        }
      }), current.failure, queryTime, 'The query exceeded its time limit. The database worker will restart on the next run.');
    } catch (error) {
      if (current && error.kind === 'worker' && session === current) dispose();
      const clean = error instanceof QueryError ? error : new QueryError(
        String(error.message ?? error).replace(/^Error:\s*/, '').replace(/\n\s*at [^\n]+[\s\S]*$/, ''), 'sql');
      clean.ran = ran;
      clean.duration = started === undefined ? 0 : performance.now() - started;
      throw clean;
    } finally {
      executing = false;
    }
  }

  return { init, run, dispose };
}
