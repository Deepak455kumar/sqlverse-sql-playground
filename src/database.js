import { AsyncDuckDB, VoidLogger } from '@duckdb/duckdb-wasm';
import workerUrl from '@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url';
import wasmUrl from '@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url';
import { createEngine, ENGINE_CONFIG, initializeConnection } from './engine-core.js';
import { QueryError } from './policy.js';

function openBrowserSession() {
  if (typeof Worker !== 'function' || typeof WebAssembly !== 'object' || typeof WebAssembly.Tag !== 'function') {
    throw new QueryError('This browser needs WebAssembly exception handling and Web Workers. Open SQLVerse in an updated browser.', 'unsupported');
  }
  const worker = new Worker(workerUrl);
  const db = new AsyncDuckDB(new VoidLogger(), worker);
  let rejectFailure;
  const failure = new Promise((_, reject) => { rejectFailure = reject; });
  // The worker can become unavailable while no query is running.
  failure.catch(() => {});
  function fail() {
    rejectFailure(new QueryError('The database worker disconnected. Run the query again to restart it.', 'worker'));
  }
  worker.addEventListener('error', fail);
  worker.addEventListener('messageerror', fail);
  return {
    failure,
    async load() {
      await db.instantiate(new URL(wasmUrl, document.baseURI).href);
      await db.open(ENGINE_CONFIG);
      const connection = await db.connect();
      try {
        const base = new URL(import.meta.env.BASE_URL, document.baseURI);
        return await initializeConnection(connection, new URL('extensions', base).href);
      } finally {
        if (!db.isDetached()) await connection.close();
      }
    },
    connect: () => db.connect(),
    stop() {
      worker.removeEventListener('error', fail);
      worker.removeEventListener('messageerror', fail);
      fail();
      void db.terminate();
    },
  };
}

export const database = createEngine(openBrowserSession);
if (import.meta.hot) import.meta.hot.dispose(() => database.dispose());
window.addEventListener('pagehide', (event) => {
  if (!event.persisted) database.dispose();
});
