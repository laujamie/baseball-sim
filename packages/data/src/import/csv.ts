const comma = 0x2c;
const quote = 0x22;
const lineFeed = 0x0a;
const carriageReturn = 0x0d;
const minus = 0x2d;
const zero = 0x30;
const one = 0x31;
const unwanted = -1;

/** Split a list of names, so `"gid team"` becomes `"gid" | "team"`. */
type Names<List extends string> = List extends `${infer Name} ${infer Rest}`
  ? Name | Names<Rest>
  : List;

/**
 * Number the columns to read, so rows can be queried as `row.text(columns.gid)`.
 * Each argument lists one or more names, separated by spaces.
 */
export function selectColumns<List extends string>(...lists: List[]) {
  const names = lists.flatMap((list) => list.split(" "));
  return Object.fromEntries(
    names.map((name, index) => [name, index]),
  ) as Record<Names<List>, number>;
}

/**
 * One record, stored as positions in the file. Play-by-play files have 183
 * columns, so fields only become strings on request.
 */
export class CsvRow {
  readonly bytes: Buffer;
  readonly starts: Int32Array;
  readonly ends: Int32Array;
  start = 0;
  end = 0;

  constructor(bytes: Buffer, columns: number) {
    this.bytes = bytes;
    this.starts = new Int32Array(columns);
    this.ends = new Int32Array(columns);
  }

  isEmpty(column: number) {
    return this.starts[column] === this.ends[column];
  }

  /** Whether a yes/no column contains "1". */
  isSet(column: number) {
    const start = this.starts[column];
    return this.ends[column] - start === 1 && this.bytes[start] === one;
  }

  equals(column: number, text: string) {
    const start = this.starts[column];
    if (this.ends[column] - start !== text.length) return false;
    for (let i = 0; i < text.length; i++) {
      if (this.bytes[start + i] !== text.charCodeAt(i)) return false;
    }
    return true;
  }

  /** A whole number, or zero when the field is empty. */
  integer(column: number) {
    let value = 0;
    let sign = 1;
    for (let i = this.starts[column]; i < this.ends[column]; i++) {
      const byte = this.bytes[i];
      const digit = byte - zero;
      if (byte === minus && i === this.starts[column]) sign = -1;
      else if (digit >= 0 && digit <= 9) value = value * 10 + digit;
      else throw Error("Expected a number, found " + this.text(column));
    }
    return sign * value;
  }

  text(column: number) {
    return this.bytes
      .toString("utf8", this.starts[column], this.ends[column])
      .replaceAll('""', '"');
  }

  /** The whole record apart from one column. */
  textWithout(column: number) {
    const before = this.bytes.toString("utf8", this.start, this.starts[column]);
    const after = this.bytes.toString("utf8", this.ends[column], this.end);
    return before + after;
  }

  setField(column: number, start: number, end: number) {
    if (column === unwanted) return;
    this.starts[column] = start;
    this.ends[column] = end;
  }
}

/**
 * Read the selected columns. Every iteration reuses the same row object, so
 * copy out anything needed later.
 */
export function* readCsv(bytes: Buffer, columns: Record<string, number>) {
  const headerEnd = findLineEnd(bytes, 0);
  const fields = locateColumns(bytes.toString("utf8", 0, headerEnd), columns);
  const row = new CsvRow(bytes, Object.keys(columns).length);
  let nextQuote = bytes.indexOf(quote, headerEnd);
  let start = headerEnd + 1;
  while (start < bytes.length) {
    const lineEnd = findLineEnd(bytes, start);
    const hasQuotes = nextQuote >= 0 && nextQuote < lineEnd;
    row.start = start;
    if (hasQuotes) {
      row.end = readQuotedRecord(row, fields);
      nextQuote = bytes.indexOf(quote, row.end);
    } else {
      row.end = lineEnd;
      readPlainRecord(row, fields);
    }
    yield row;
    start = row.end + 1;
  }
}

/** Map each field in the file to a selected column, up to the last one needed. */
function locateColumns(header: string, columns: Record<string, number>) {
  const names = header
    .replace(/^\ufeff/, "")
    .trim()
    .split(",");
  for (const name of Object.keys(columns)) {
    if (!names.includes(name)) throw Error("Missing column " + name);
  }
  const fields = names.map((name) => columns[name] ?? unwanted);
  return fields.slice(0, fields.findLastIndex((c) => c !== unwanted) + 1);
}

function findLineEnd(bytes: Buffer, from: number) {
  const end = bytes.indexOf(lineFeed, from);
  return end < 0 ? bytes.length : end;
}

/** Without quotes, every comma separates two fields. */
function readPlainRecord(row: CsvRow, fields: number[]) {
  const { bytes } = row;
  const end = bytes[row.end - 1] === carriageReturn ? row.end - 1 : row.end;
  let start = row.start;
  for (const column of fields) {
    if (start > end) throw Error("Short record at byte " + row.start);
    let fieldEnd = start;
    while (fieldEnd < end && bytes[fieldEnd] !== comma) fieldEnd++;
    row.setField(column, start, fieldEnd);
    start = fieldEnd + 1;
  }
}

/** Quoted fields may contain commas and line breaks. Returns the record's end. */
function readQuotedRecord(row: CsvRow, fields: number[]) {
  const { bytes } = row;
  let position = row.start;
  for (let field = 0; ; field++) {
    const quoted = bytes[position] === quote;
    const start = quoted ? position + 1 : position;
    const end = quoted
      ? findClosingQuote(bytes, start)
      : findPlainFieldEnd(bytes, start);
    row.setField(fields[field] ?? unwanted, start, end);

    position = quoted ? end + 1 : end;
    if (bytes[position] === carriageReturn) position++;
    if (bytes[position] === comma) {
      position++;
      continue;
    }
    if (position < bytes.length && bytes[position] !== lineFeed)
      throw Error("Unexpected text after a quote at byte " + position);
    if (field + 1 < fields.length)
      throw Error("Short record at byte " + row.start);
    return position;
  }
}

function findClosingQuote(bytes: Buffer, from: number) {
  let position = bytes.indexOf(quote, from);
  // Two quotes in a row stand for a literal quote.
  while (position >= 0 && bytes[position + 1] === quote)
    position = bytes.indexOf(quote, position + 2);
  if (position < 0) throw Error("Unclosed quote at byte " + from);
  return position;
}

function findPlainFieldEnd(bytes: Buffer, from: number) {
  let end = from;
  while (end < bytes.length && bytes[end] !== comma && bytes[end] !== lineFeed)
    end++;
  const endsLine = bytes[end] !== comma;
  return endsLine && end > from && bytes[end - 1] === carriageReturn
    ? end - 1
    : end;
}
