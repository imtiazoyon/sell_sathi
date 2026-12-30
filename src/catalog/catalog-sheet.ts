// Minimal bounded OOXML workbook (one plain catalog sheet; no formulas/macros/links).
export const HEADERS = [
  'id',
  'revision',
  'title',
  'category',
  'description',
  'price',
  'stock',
  'active',
  'expected_stock'
] as const;
export type Column=typeof HEADERS[number];
export type CatalogInput=Partial<Record<Column,unknown>>;
const utf8 = new TextEncoder(),
  decoder = new TextDecoder('utf-8', { fatal: true });
const MAX_FILE = 4 * 1024 * 1024,
  MAX_XML = 2 * 1024 * 1024,
  MAX_ROWS = 551;
const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const xml = (s:unknown) =>
  String(s ?? '')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '\uFFFD')
    .replace(
      /[&<>"']/g,
      (c) => (({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }) as Record<string,string>)[c]
    );
const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  for (let j = 0; j < 8; j++) i = (i >>> 1) ^ (i & 1 ? 0xedb88320 : 0);
  return i >>> 0;
});
function crc32(bytes:Uint8Array) {
  let crc = 0xffffffff;
  for (const b of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ b) & 255];
  return (crc ^ 0xffffffff) >>> 0;
}
function header(n:number) {
  const a = new Uint8Array(n),
    v = new DataView(a.buffer);
  return { a, u16: (i:number, x:number) => v.setUint16(i, x, true), u32: (i:number, x:number) => v.setUint32(i, x, true) };
}
function zip(files:Record<string,string>) {
  let offset = 0,
    centralLength = 0;
  const local:Uint8Array<ArrayBuffer>[] = [],
    central:Uint8Array<ArrayBuffer>[] = [];
  for (const [name, content] of Object.entries(files)) {
    const path = utf8.encode(name),
      data = utf8.encode(content),
      crc = crc32(data),
      h = header(30),
      c = header(46);
    h.u32(0, 0x04034b50);
    h.u16(4, 20);
    h.u32(14, crc);
    h.u32(18, data.length);
    h.u32(22, data.length);
    h.u16(26, path.length);
    c.u32(0, 0x02014b50);
    c.u16(4, 20);
    c.u16(6, 20);
    c.u32(16, crc);
    c.u32(20, data.length);
    c.u32(24, data.length);
    c.u16(28, path.length);
    c.u32(42, offset);
    local.push(h.a, path, data);
    central.push(c.a, path);
    offset += 30 + path.length + data.length;
    centralLength += 46 + path.length;
  }
  const end = header(22);
  end.u32(0, 0x06054b50);
  end.u16(8, central.length / 2);
  end.u16(10, central.length / 2);
  end.u32(12, centralLength);
  end.u32(16, offset);
  return new Blob([...local, ...central, end.a], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
}
export function makeWorkbook(rows:readonly CatalogInput[]) {
  if (rows.length > 550) throw Error('Too many catalog rows');
  const data = [HEADERS, ...rows.map((p) => HEADERS.map((k) => p[k] ?? ''))];
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="${ns}"><sheetData>${data
    .map(
      (row, i) =>
        `<row r="${i + 1}">${row
          .map((value, j) => {
            const ref = String.fromCharCode(65 + j) + (i + 1);
            return typeof value === 'number'
              ? `<c r="${ref}"><v>${value}</v></c>`
              : typeof value === 'boolean'
                ? `<c r="${ref}" t="b"><v>${value ? 1 : 0}</v></c>`
                : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
          })
          .join('')}</row>`
    )
    .join('')}</sheetData></worksheet>`;
  return zip({
    '[Content_Types].xml': `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
    '_rels/.rels':
      '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': `<?xml version="1.0"?><workbook xmlns="${ns}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Catalog" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels':
      '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': sheet
  });
}
function bad():never {
  throw Error('Unsupported or damaged Excel file. Use the downloaded one-sheet .xlsx template.');
}
async function unzipCatalog(buffer:ArrayBuffer) {
  const a = new Uint8Array(buffer),
    v = new DataView(buffer);
  if (a.length < 22 || a.length > MAX_FILE) bad();
  const u16 = (i:number) => v.getUint16(i, true),
    u32 = (i:number) => v.getUint32(i, true);
  let end = -1;
  for (let i = a.length - 22; i >= Math.max(0, a.length - 65557); i--)
    if (u32(i) === 0x06054b50 && i + 22 + u16(i + 20) === a.length) {
      end = i;
      break;
    }
  if (
    end < 0 ||
    u16(end + 4) ||
    u16(end + 6) ||
    u16(end + 8) !== u16(end + 10) ||
    u16(end + 10) > 100 ||
    u32(end + 12) + u32(end + 16) !== end
  )
    bad();
  let pos = u32(end + 16);
  const files = new Map<string,{flags:number;method:number;crc:number;packed:number;size:number;offset:number}>();
  for (let n = 0; n < u16(end + 10); n++) {
    if (pos + 46 > end || u32(pos) !== 0x02014b50) bad();
    const flags = u16(pos + 8),
      method = u16(pos + 10),
      crc = u32(pos + 16),
      packed = u32(pos + 20),
      size = u32(pos + 24),
      nameLen = u16(pos + 28),
      extra = u16(pos + 30),
      comment = u16(pos + 32),
      offset = u32(pos + 42);
    if (pos + 46 + nameLen + extra + comment > end || offset + 30 > u32(end + 16)) bad();
    const name = decoder.decode(a.subarray(pos + 46, pos + 46 + nameLen));
    if (
      files.has(name) ||
      name.includes('..') ||
      name.includes('\\') ||
      name.startsWith('/') ||
      /vbaProject|macrosheets|externalLinks|\.bin$/i.test(name)
    )
      bad();
    files.set(name, { flags, method, crc, packed, size, offset });
    pos += 46 + nameLen + extra + comment;
  }
  if (pos !== end) bad();
  return async (name:string) => {
    const f = files.get(name);
    if (!f) return null;
    const o = f.offset;
    if (
      f.flags & 1 ||
      ![0, 8].includes(f.method) ||
      f.size > MAX_XML ||
      u32(o) !== 0x04034b50 ||
      u16(o + 8) !== f.method ||
      u16(o + 6) & 1
    )
      bad();
    const start = o + 30 + u16(o + 26) + u16(o + 28);
    if (start + f.packed > u32(end + 16) || start < o + 30) bad();
    let bytes = a.subarray(start, start + f.packed);
    if (f.method === 8) {
      if (typeof DecompressionStream !== 'function')
        throw Error('This browser cannot open compressed Excel files. Try Chrome or import CSV.');
      const reader = new Blob([bytes])
        .stream()
        .pipeThrough(new DecompressionStream('deflate-raw'))
        .getReader();
      const chunks:Uint8Array[] = [];
      let total = 0;
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          total += value.length;
          if (total > MAX_XML || total > f.size) {
            await reader.cancel();
            bad();
          }
          chunks.push(value);
        }
      } finally {
        reader.releaseLock();
      }
      bytes = new Uint8Array(total);
      let i = 0;
      for (const c of chunks) {
        bytes.set(c, i);
        i += c.length;
      }
    }
    if (bytes.length !== f.size || crc32(bytes) !== f.crc) bad();
    return decoder.decode(bytes);
  };
}
const parseXml = (t:string|null) => {
  if (t === null || /<!DOCTYPE|<!ENTITY/i.test(t)) bad();
  const d = new DOMParser().parseFromString(t, 'application/xml');
  if (d.getElementsByTagName('parsererror').length) bad();
  return d;
};
const elems = (d:Document|Element, n:string) => Array.from(d.getElementsByTagNameNS('*', n));
const children = (e:Element, n:string) => Array.from(e.children).filter((x) => x.localName === n);
const textRuns = (e:Element) =>
  elems(e, 't')
    .filter((t) => !t.closest('rPh'))
    .map((t) => t.textContent)
    .join('');
async function excelRows(buffer:ArrayBuffer) {
  const get = await unzipCatalog(buffer);
  const book = parseXml(await get('xl/workbook.xml')),
    sheets = elems(book, 'sheet');
  if (
    sheets.length !== 1 ||
    elems(book, 'externalReference').length ||
    elems(book, 'definedName').length
  )
    bad();
  const rels = parseXml(await get('xl/_rels/workbook.xml.rels'));
  const id = sheets[0].getAttributeNS(
    'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
    'id'
  );
  if (elems(rels, 'Relationship').some((x) => x.getAttribute('TargetMode') === 'External')) bad();
  const rel = elems(rels, 'Relationship').find((x) => x.getAttribute('Id') === id);
  if (
    !rel ||
    rel.getAttribute('TargetMode') === 'External' ||
    !rel.getAttribute('Type')?.endsWith('/worksheet')
  )
    bad();
  const target = rel.getAttribute('Target');
  if (!target || !/^\/?(?:xl\/)?worksheets\/sheet[1-9]\d*\.xml$/.test(target)) bad();
  const doc = parseXml(
    await get(
      target.startsWith('/') ? target.slice(1) : target.startsWith('xl/') ? target : 'xl/' + target
    )
  );
  if (elems(doc, 'hyperlink').length || elems(doc, 'externalReference').length) bad();
  const sharedXML = await get('xl/sharedStrings.xml');
  const shared = sharedXML ? elems(parseXml(sharedXML), 'si').map(textRuns) : [];
  if (shared.length > MAX_ROWS * 9) bad();
  const all = elems(doc, 'row');
  if (all.length > MAX_ROWS) throw Error('Maximum 550 catalog rows');
  const rows:string[][] = [];
  let previous = 0;
  for (const r of all) {
    const rowNum = Number(r.getAttribute('r'));
    if (
      !Number.isInteger(rowNum) ||
      rowNum <= previous ||
      rowNum > MAX_ROWS ||
      (!previous && rowNum !== 1)
    )
      bad();
    if (rowNum === 1 && previous !== 0) bad();
    previous = rowNum;
    const values = Array<string>(9).fill(''),
      seen = new Set<number>();
    for (const c of children(r, 'c')) {
      const ref = c.getAttribute('r'),
        m = /^([A-Z]+)([1-9]\d*)$/.exec(ref || '');
      if (!m || Number(m[2]) !== rowNum) bad();
      const col = m[1].length === 1 ? m[1].charCodeAt(0) - 65 : 99;
      if (children(c, 'f').length)
        throw Error('Formulas are not allowed in catalog files. Paste values first.');
      const type = c.getAttribute('t') || 'n',
        v = children(c, 'v')[0]?.textContent ?? '';
      let value = '';
      if (type === 'inlineStr') value = textRuns(c);
      else if (type === 's') {
        if (!/^\d+$/.test(v) || Number(v) >= shared.length) bad();
        value = shared[Number(v)];
      } else if (type === 'b') {
        if (!['0', '1'].includes(v)) bad();
        value = v === '1' ? 'true' : 'false';
      } else if (type === 'n' || type === 'str') value = v;
      else if (v) bad();
      if (col > 8) {
        if (value) throw Error('Unexpected column in catalog file');
        continue;
      }
      if (seen.has(col)) bad();
      seen.add(col);
      values[col] = value;
    }
    if (rowNum === 1 || values.some((v) => v !== '')) rows.push(values);
  }
  return rows;
}
function csvRows(t:string) {
  const rows:string[][] = [];
  let row:string[] = [],
    cell = '',
    quote = false,
    closed = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quote) {
      if (c === '"') {
        if (t[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quote = false;
          closed = true;
        }
      } else cell += c;
      continue;
    }
    if (c === '"') {
      if (cell || closed) throw Error('Invalid CSV quotes');
      quote = true;
      continue;
    }
    if (c === ',' || c === '\n' || c === '\r') {
      row.push(cell);
      cell = '';
      closed = false;
      if (c !== ',') {
        if (c === '\r' && t[i + 1] === '\n') i++;
        if (row.some((x) => x !== '')) rows.push(row);
        row = [];
        if (rows.length > MAX_ROWS) throw Error('Maximum 550 catalog rows');
      }
      continue;
    }
    if (closed) throw Error('Invalid CSV quotes');
    cell += c;
  }
  if (quote) throw Error('Invalid CSV quotes');
  row.push(cell);
  if (row.some((x) => x !== '')) rows.push(row);
  return rows;
}
export async function readCatalog(file:File|null):Promise<CatalogInput[]> {
  if (!file || !file.size || file.size > MAX_FILE)
    throw Error('Choose a .xlsx or UTF-8 .csv file (maximum 4 MB)');
  const buffer = await file.arrayBuffer();
  let rows;
  if (/\.xlsx$/i.test(file.name)) rows = await excelRows(buffer);
  else if (/\.csv$/i.test(file.name)) rows = csvRows(decoder.decode(buffer).replace(/^\uFEFF/, ''));
  else throw Error('Only .xlsx or .csv files are supported');
  if (
    rows.length < 2 ||
    rows.length > MAX_ROWS ||
    rows[0].length !== 9 ||
    !HEADERS.every((h, i) => rows[0][i].trim().toLowerCase() === h)
  )
    throw Error('Use the exact columns from the Excel template. Include at least one product row.');
  if (rows.some((r) => r.length !== 9)) throw Error('Every row must have exactly nine columns');
  return rows.slice(1).map((r) => Object.fromEntries(HEADERS.map((h, i) => [h, r[i]])));
}
