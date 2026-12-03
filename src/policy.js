import { TABLES } from './data.js';

export const MAX_SQL_LENGTH = 16000;
const QUERY_NODES = new Set(['SELECT_NODE', 'SET_OPERATION_NODE']);
const EXPRESSIONS = new Set(['BETWEEN', 'CASE', 'CAST', 'COLLATE', 'COLUMN_REF', 'COMPARISON', 'CONJUNCTION',
  'CONSTANT', 'FUNCTION', 'OPERATOR', 'STAR', 'SUBQUERY', 'WINDOW']);
const BUILTINS = new Set((
  '+ - * / // % ^ ** & | # ~ << >> || ~~ !~~ ~~* !~~* list_value array_value ' +
  'count count_star sum avg min max median mode stddev stddev_samp stddev_pop variance var_samp var_pop ' +
  'round abs ceil ceiling floor sqrt pow power sign trunc mod greatest least coalesce nullif if ifnull ' +
  'lower upper length char_length concat concat_ws trim ltrim rtrim left right substring substr replace ' +
  'starts_with ends_with contains strpos position string_agg group_concat list array_agg first last ' +
  'date_trunc date_part date_diff date_add date_sub datepart datediff year month day dayofweek quarter ' +
  'extract strftime strptime try_strptime make_date current_date current_timestamp now today ' +
  'row_number rank dense_rank percent_rank cume_dist ntile lag lead first_value last_value nth_value ' +
  'bool_and bool_or any_value arg_max arg_min sum_no_overflow isfinite isnan'
).split(/\s+/));

export class QueryError extends Error {
  constructor(message, kind = 'policy') {
    super(message);
    this.name = 'QueryError';
    this.kind = kind;
  }
}

export function validateInput(sql) {
  if (!sql.trim()) throw new QueryError('Enter a SQL query before running it.');
  if (sql.length > MAX_SQL_LENGTH) throw new QueryError('Keep queries under 16,000 characters.');
  if (sql.includes('\0')) throw new QueryError('The query contains an unsupported null character.');
}

export function validateAst(ast) {
  if (ast.error) {
    if (ast.error_type === 'parser') throw new QueryError('Syntax error: ' + ast.error_message, 'syntax');
    throw new QueryError('Run one read-only SELECT query. Writes, settings, external files, and extensions are unavailable.');
  }
  if (ast.statements?.length !== 1) throw new QueryError('Enter one SELECT statement at a time.');
  const scope = new Set();
  checkQuery(ast.statements[0].node, scope);
}

function checkQuery(node, outerScope) {
  if (!QUERY_NODES.has(node?.type)) throw new QueryError('This query form is outside the supported SELECT subset.');
  const scope = new Set(outerScope);
  for (const entry of node.cte_map?.map ?? []) {
    const name = entry.key;
    const query = entry.value?.query?.node ?? entry.value?.query;
    if (typeof name !== 'string' || !query) throw new QueryError('This CTE form is unsupported.');
    checkQuery(query, scope);
    scope.add(name.toLowerCase());
  }
  for (const [key, value] of Object.entries(node)) {
    if (key !== 'cte_map') checkTree(value, scope, key);
  }
}

function checkSource(node, scope) {
  switch (node?.type) {
    case 'BASE_TABLE': {
      const name = node.table_name.toLowerCase();
      if (node.catalog_name || (node.schema_name && node.schema_name.toLowerCase() !== 'main')) {
        throw new QueryError('Use tables from the sample database.');
      }
      if (!TABLES.includes(name) && (node.schema_name || !scope.has(name))) {
        throw new QueryError('Table "' + node.table_name + '" was not found in the learning database.', 'sql');
      }
      return;
    }
    case 'JOIN':
      checkSource(node.left, scope);
      checkSource(node.right, scope);
      checkTree(node.condition, scope);
      return;
    case 'SUBQUERY':
      checkQuery(node.subquery?.node ?? node.subquery, scope);
      return;
    case 'EXPRESSION_LIST':
      checkTree(node.values, scope);
      return;
    case 'EMPTY':
      return;
    default:
      throw new QueryError('Use the sample tables, CTEs, or subqueries in FROM. Table functions and files are unavailable.');
  }
}

function checkTree(value, scope, key) {
  if (!value || typeof value !== 'object') return;
  if (key === 'from_table') { checkSource(value, scope); return; }
  if (typeof value.type === 'string' && value.type.endsWith('_NODE')) { checkQuery(value, scope); return; }
  if (value.class && !EXPRESSIONS.has(value.class)) throw new QueryError('This SQL expression is outside the supported subset.');
  if (value.function_name && (value.schema || value.catalog || !BUILTINS.has(value.function_name.toLowerCase()))) {
    throw new QueryError('Function "' + value.function_name + '" is unavailable. Check its name or choose a supported SQL function.');
  }
  for (const [childKey, child] of Object.entries(value)) checkTree(child, scope, childKey);
}
