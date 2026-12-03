export const ROW_LIMIT = 500;

function decimalString(value, scale) {
  let integer = 0n;
  for (let i = value.length - 1; i >= 0; i -= 1) integer = (integer << 32n) | BigInt(value[i]);
  integer = BigInt.asIntN(value.length * 32, integer);
  if (scale <= 0) return String(integer) + '0'.repeat(-scale);
  const sign = integer < 0n ? '-' : '';
  const digits = String(integer < 0n ? -integer : integer).padStart(scale + 1, '0');
  return sign + digits.slice(0, -scale) + '.' + digits.slice(-scale);
}

function timestampString(vector, index, type, value) {
  let offset = index;
  for (const chunk of vector.data) {
    if (offset >= chunk.length) { offset -= chunk.length; continue; }
    const raw = chunk.values[offset * chunk.stride];
    if (typeof raw !== 'bigint') break;
    const digits = [0, 3, 6, 9][type.unit];
    const scale = 10n ** BigInt(digits);
    const fraction = ((raw % scale) + scale) % scale;
    const date = new Date(Number((raw - fraction) / scale) * 1000);
    if (!Number.isFinite(date.getTime())) return String(raw);
    return date.toISOString().replace('.000Z', (digits ? '.' + String(fraction).padStart(digits, '0') : '') + 'Z');
  }
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : String(value);
}

function convertCell(value, vector, index) {
  if (value == null) return null;
  const type = vector.type;
  const name = String(type);
  if (name.startsWith('Decimal')) return decimalString(value, type.scale);
  if (name.startsWith('Date')) {
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? date.toISOString().split('T')[0] : String(value);
  }
  if (name.startsWith('Timestamp')) return timestampString(vector, index, type, value);
  if (name.startsWith('Time') || name.startsWith('Duration')) return String(value);
  if (value instanceof Uint8Array) return '0x' + Array.from(value, (byte) => byte.toString(16).padStart(2, '0')).join('');
  if (typeof value === 'object') {
    if (typeof value.get === 'function' && Number.isInteger(value.length)) {
      return Array.from({ length: value.length }, (_, i) => convertCell(value.get(i), value, i));
    }
    const children = type.children ?? [];
    const fields = value.toJSON?.() ?? value;
    return Object.fromEntries(Object.entries(fields).map(([key, child]) => {
      const field = children.find((item) => item.name === key);
      return [key, field ? convertCell(child, { type: field.type, data: [] }, 0) : child];
    }));
  }
  return value;
}

function columnKind(type) {
  if (/^(?:U?Int|Decimal)/i.test(type)) return 'exact';
  if (/^Float/.test(type)) return 'float';
  return 'other';
}

export function serializeTable(table, limit = ROW_LIMIT) {
  const columns = table.schema.fields.map(({ name, type }) => ({ name, type: String(type), kind: columnKind(String(type)) }));
  const vectors = columns.map((_, index) => table.getChildAt(index));
  const rows = Array.from({ length: Math.min(table.numRows, limit) }, (_, index) =>
    vectors.map((vector) => convertCell(vector.get(index), vector, index)));
  return { columns, rows, truncated: table.numRows > limit };
}

function jsonValue(_key, value) {
  if (typeof value === 'bigint' || (typeof value === 'number' && !Number.isFinite(value))) return String(value);
  return value;
}

export function cellText(value) {
  if (value === null) return 'NULL';
  return typeof value === 'object' ? JSON.stringify(value, jsonValue) : String(value);
}

export function exportJson(result) {
  return JSON.stringify({
    columns: result.columns.map(({ name, type }) => ({ name, type })),
    rows: result.rows,
    truncated: result.truncated,
  }, jsonValue, 2);
}

export function exportCsv(result) {
  const quote = (value) => '"' + String(value).replaceAll('"', '""') + '"';
  return [
    result.columns.map(({ name }) => quote(name)).join(','),
    ...result.rows.map((row) => row.map((cell) => cell === null ? '' : quote(cellText(cell))).join(',')),
  ].join('\r\n') + '\r\n';
}

function exactValue(value) {
  const [whole, fraction = ''] = String(value).split('.');
  return [BigInt(whole + fraction), 10n ** BigInt(fraction.length)];
}

export function compareCells(a, b, kind) {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  if (kind === 'exact') {
    const [x, xs] = exactValue(a);
    const [y, ys] = exactValue(b);
    const delta = x * ys - y * xs;
    return delta === 0n ? 0 : delta > 0n ? 1 : -1;
  }
  if (kind === 'float' && Number.isFinite(a) && Number.isFinite(b)) return a - b;
  return cellText(a).localeCompare(cellText(b), 'en-IN', { numeric: true });
}

export function grade(result, expected, challenge) {
  if (!challenge.columns.every((name, index) => name === result.columns[index]?.name.toLowerCase()) ||
    result.columns.length !== expected.columns.length) {
    return { solved: false, message: 'Check the output column names and order.' };
  }
  if (result.truncated || expected.truncated || result.rows.length !== expected.rows.length) {
    return { solved: false, message: 'Check the number of returned rows.' };
  }
  const sameRow = (row, target) => row.every((value, index) => {
    const wanted = target[index];
    if (value === null || wanted === null) return value === wanted;
    const left = result.columns[index].kind;
    const right = expected.columns[index].kind;
    if (left === 'exact' && right === 'exact') return compareCells(value, wanted, 'exact') === 0;
    if (left !== 'other' && right !== 'other') {
      const a = Number(value);
      const b = Number(wanted);
      if (!Number.isFinite(a) || !Number.isFinite(b)) return Object.is(a, b);
      return Math.abs(a - b) <= Math.max(1e-8, Math.abs(b) * Number.EPSILON * 8);
    }
    return typeof value === typeof wanted && cellText(value) === cellText(wanted);
  });
  const unmatched = [...expected.rows];
  const matches = result.rows.every((row, index) => {
    if (challenge.ordered) return sameRow(row, expected.rows[index]);
    const match = unmatched.findIndex((target) => sameRow(row, target));
    if (match === -1) return false;
    unmatched.splice(match, 1);
    return true;
  });
  return matches
    ? { solved: true, message: 'Challenge solved. Your results match.' }
    : { solved: false, message: challenge.ordered ? 'Check the result values and sorting.' : 'Check the values returned by your query.' };
}
