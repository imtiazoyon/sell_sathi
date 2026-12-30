// No key, passphrase, or plaintext is saved or sent. AES-GCM authenticates the
// ciphertext and fixed versioned header. New cryptographically random salt and IV
// per export; a bounded PBKDF2 work factor prevents malicious import parameters.
const FORMAT = 'salessathi.market.recovery',
  FILE = 'salessathi.encrypted.recovery';
const ITERATIONS = 600000,
  MAX_BYTES = 8 * 1024 * 1024,
  MAX_FILE = 12 * 1024 * 1024;
const enc = new TextEncoder(),
  dec = new TextDecoder('utf-8', { fatal: true });
function fail():never {
  throw new Error('Invalid or incomplete recovery snapshot.');
}
type Row=Record<string,unknown>;
type RecoverySnapshot={exported_at:string;products:(Row&{id:number;active:boolean;deleted_at:string|null;stock:number})[];orders:(Row&{id:string;total:number})[];items:(Row&{order_id:string;product_id:number;quantity:number;price:number})[];costs:(Row&{product_id:number})[];order_costs:(Row&{order_id:string;product_id:number})[];expenses:Row[];coupons:(Row&{code:string})[]};
const obj = (x:unknown):x is Row => x !== null && typeof x === 'object' && !Array.isArray(x);
const exact = (o:unknown, keys:readonly string[]):o is Row =>
  obj(o) && Object.keys(o).length === keys.length && keys.every((k) => Object.hasOwn(o, k));
const str = (x:unknown, max:number):x is string => typeof x === 'string' && x.length <= max;
const num = (x:unknown, min = 0, max = Number.MAX_SAFE_INTEGER):x is number =>
  typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max;
const int = (x:unknown, min = 0, max = Number.MAX_SAFE_INTEGER):x is number =>
  typeof x==='number' && Number.isSafeInteger(x) && x >= min && x <= max;
const id = (x:unknown):x is string => typeof x === 'string' && /^[1-9]\d{0,18}$/.test(x);
const uuid = (x:unknown):x is string =>
  typeof x === 'string' && /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(x);
const date = (x:unknown):x is string => str(x, 48) && !Number.isNaN(Date.parse(x));
const nullable = (x:unknown, p:(v:unknown)=>boolean) => x === null || p(x);
const has = (x:unknown, allowed:readonly unknown[]) => allowed.includes(x);
const bool = (x:unknown):x is boolean => typeof x === 'boolean';
const variant = (x:Row) =>
  nullable(x.variant_family, (s) => str(s, 80)) &&
  nullable(x.variant_size, (s) => str(s, 40)) &&
  nullable(x.variant_color, (s) => str(s, 40));
function list(x:unknown, max:number, keys:readonly string[], check:(a:Row)=>boolean):asserts x is Row[] {
  if (!Array.isArray(x) || x.length > max || x.some((a) => !exact(a, keys) || !check(a))) fail();
}
function unique<T,K>(rows:T[], key:(row:T)=>K) {
  const s = new Set<K>();
  for (const row of rows) {
    const k = key(row);
    if (s.has(k)) fail();
    s.add(k);
  }
  return s;
}
const profile = (x:unknown) =>
  exact(x, ['language', 'tone', 'detail', 'layout', 'next_step']) &&
  has(x.language, ['auto', 'bn', 'en']) &&
  has(x.tone, ['natural', 'friendly', 'professional']) &&
  has(x.detail, ['balanced', 'brief', 'expanded']) &&
  has(x.layout, ['spacious', 'paragraphs', 'bullets']) &&
  has(x.next_step, ['as_needed', 'suggest']);
export function validateSnapshot(input:unknown) {
  const s=input;
  if (
    !exact(s, [
      'format',
      'version',
      'exported_at',
      'workspace',
      'products',
      'orders',
      'items',
      'costs',
      'order_costs',
      'expenses',
      'coupons',
      'ai_instructions'
    ]) ||
    s.format !== FORMAT ||
    s.version !== 1 ||
    !date(s.exported_at) ||
    !uuid(s.workspace)
  )
    fail();
  list(
    s.products,
    2000,
    [
      'id',
      'title',
      'category',
      'price',
      'stock',
      'rating',
      'discount',
      'description',
      'active',
      'deleted_at',
      'revision',
      'variant_family',
      'variant_size',
      'variant_color'
    ],
    (p) =>
      int(p.id, 1) &&
      str(p.title, 180) &&
      str(p.category, 120) &&
      int(p.price, 1, 100000000) &&
      int(p.stock, 0, 100000) &&
      num(p.rating) &&
      int(p.discount) &&
      str(p.description, 3000) &&
      bool(p.active) &&
      nullable(p.deleted_at, date) &&
      int(p.revision, 1) &&
      variant(p)
  );
  list(
    s.orders,
    10000,
    [
      'id',
      'status',
      'paid',
      'total',
      'created_at',
      'payment_method',
      'fulfillment_version',
      'fulfillment_status',
      'delivery_fee',
      'refund_status',
      'coupon_code',
      'discount_amount',
      'source_channel'
    ],
    (o) =>
      id(o.id) &&
      has(o.status, ['pending', 'confirmed', 'cancelled']) &&
      bool(o.paid) &&
      (!o.paid || o.status === 'confirmed') &&
      int(o.total) &&
      date(o.created_at) &&
      nullable(o.payment_method, (x) => has(x, ['cod_preview', 'online_preview'])) &&
      int(o.fulfillment_version, 0, 1) &&
      nullable(o.fulfillment_status, (x) =>
        has(x, [
          'pending',
          'confirmed',
          'packed',
          'shipped',
          'delivered',
          'cancelled',
          'return_requested',
          'returned'
        ])
      ) &&
      int(o.delivery_fee, 0, 100000) &&
      has(o.refund_status, ['none', 'pending_preview', 'refunded_preview']) &&
      nullable(o.coupon_code, (x) => str(x, 20)) &&
      int(o.discount_amount, 0, o.total as number) &&
      has(o.source_channel, ['website', 'chat_ai'])
  );
  list(
    s.items,
    50000,
    [
      'order_id',
      'product_id',
      'title',
      'quantity',
      'price',
      'variant_family',
      'variant_size',
      'variant_color'
    ],
    (i) =>
      id(i.order_id) &&
      int(i.product_id, 1) &&
      str(i.title, 180) &&
      int(i.quantity, 1, 99) &&
      int(i.price, 1, 100000000) &&
      variant(i)
  );
  list(
    s.costs,
    2000,
    ['product_id', 'unit_cost', 'revision', 'updated_at'],
    (c) =>
      int(c.product_id, 1) &&
      nullable(c.unit_cost, (x) => num(x, 0, 100000000)) &&
      int(c.revision, 1) &&
      date(c.updated_at)
  );
  list(
    s.order_costs,
    50000,
    ['order_id', 'product_id', 'unit_cost', 'captured_at'],
    (c) =>
      id(c.order_id) &&
      int(c.product_id, 1) &&
      num(c.unit_cost, 0, 100000000) &&
      date(c.captured_at)
  );
  list(
    s.expenses,
    5000,
    ['expense_date', 'category', 'amount', 'created_at', 'voided_at'],
    (e) =>
      date(e.expense_date) &&
      has(e.category, ['rent', 'shipping', 'marketing', 'salary', 'utilities', 'other']) &&
      num(e.amount, 0.01, 100000000) &&
      date(e.created_at) &&
      nullable(e.voided_at, date)
  );
  list(
    s.coupons,
    1000,
    [
      'code',
      'kind',
      'value',
      'min_subtotal',
      'max_discount',
      'starts_on',
      'ends_on',
      'max_uses',
      'per_buyer_limit',
      'active',
      'revision',
      'created_at'
    ],
    (c) =>
      str(c.code, 20) &&
      has(c.kind, ['fixed', 'percent']) &&
      int(c.value, 1, 100000000) &&
      int(c.min_subtotal) &&
      nullable(c.max_discount, (x) => int(x, 1)) &&
      date(c.starts_on) &&
      date(c.ends_on) &&
      int(c.max_uses, 1, 100) &&
      int(c.per_buyer_limit, 1, c.max_uses as number) &&
      bool(c.active) &&
      int(c.revision, 1) &&
      date(c.created_at)
  );
  const a = s.ai_instructions;
  if (
    !exact(a, ['owner', 'customer', 'revision']) ||
    !int(a.revision) ||
    !profile(a.owner) ||
    !profile(a.customer)
  )
    fail();
  // All fields and exact shapes above have been validated before narrowing for relational checks.
  const checked=s as unknown as RecoverySnapshot;
  const products = unique(checked.products, (p) => p.id),
    orders = unique(checked.orders, (o) => o.id),
    items = unique(checked.items, (i) => i.order_id + ':' + i.product_id);
  unique(checked.costs, (c) => c.product_id);
  unique(checked.order_costs, (c) => c.order_id + ':' + c.product_id);
  unique(checked.coupons, (c) => c.code);
  const totals = new Map<string,number>();
  for (const i of checked.items) {
    if (!products.has(i.product_id) || !orders.has(i.order_id)) fail();
    totals.set(i.order_id, (totals.get(i.order_id) || 0) + i.quantity * i.price);
  }
  for (const o of checked.orders) {
    if (!totals.has(o.id) || totals.get(o.id) !== o.total) fail();
  }
  if (
    checked.costs.some((c) => !products.has(c.product_id)) ||
    checked.order_costs.some((c) => !items.has(c.order_id + ':' + c.product_id))
  )
    fail();
  return {
    exportedAt: checked.exported_at,
    products: checked.products.length,
    activeProducts: checked.products.filter((p) => p.active && !p.deleted_at).length,
    stock: checked.products.filter((p) => p.active && !p.deleted_at).reduce((a, p) => a + p.stock, 0),
    orders: checked.orders.length,
    items: checked.items.length,
    expenses: checked.expenses.length,
    coupons: checked.coupons.length
  };
}
function pass(p:unknown):string {
  if (typeof p !== 'string' || p.length < 12 || p.length > 128)
    throw new Error('Backup passphrase must contain 12–128 characters.');
  return p;
}
function b64(bytes:Uint8Array) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 32768)
    s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s);
}
function unb64(s:unknown, max:number):Uint8Array<ArrayBuffer> {
  if (
    typeof s !== 'string' ||
    s.length > Math.ceil(max / 3) * 4 ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(s) ||
    s.length % 4 !== 0
  )
    fail();
  const x = atob(s);
  if (x.length > max) fail();
  return Uint8Array.from(x, (c) => c.charCodeAt(0));
}
function header(salt:string, iv:string) {
  return {
    format: FILE,
    version: 1,
    kdf: 'PBKDF2-SHA256',
    iterations: ITERATIONS,
    cipher: 'AES-256-GCM',
    salt,
    iv
  };
}
async function key(passphrase:unknown, salt:Uint8Array<ArrayBuffer>) {
  const material = await crypto.subtle.importKey(
    'raw',
    enc.encode(pass(passphrase)),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}
export async function encryptSnapshot(snapshot:unknown, passphrase:unknown) {
  validateSnapshot(snapshot);
  pass(passphrase);
  const bytes = enc.encode(JSON.stringify(snapshot));
  if (bytes.length > MAX_BYTES) fail();
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12)),
    h = header(b64(salt), b64(iv));
  try {
    const data = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: enc.encode(JSON.stringify(h)), tagLength: 128 },
      await key(passphrase, salt),
      bytes
    );
    return JSON.stringify({ ...h, data: b64(new Uint8Array(data)) });
  } finally {
    bytes.fill(0);
  }
}
export async function decryptSnapshot(file:unknown, passphrase:unknown):Promise<unknown> {
  pass(passphrase);
  if (typeof file !== 'string' || file.length > MAX_FILE) fail();
  const h:unknown = JSON.parse(file);
  if (
    !exact(h, ['format', 'version', 'kdf', 'iterations', 'cipher', 'salt', 'iv', 'data']) ||
    h.format !== FILE ||
    h.version !== 1 ||
    h.kdf !== 'PBKDF2-SHA256' ||
    h.iterations !== ITERATIONS ||
    h.cipher !== 'AES-256-GCM'
  )
    fail();
  const salt = unb64(h.salt, 16),
    iv = unb64(h.iv, 12),
    data = unb64(h.data, MAX_BYTES + 16);
  if (salt.length !== 16 || iv.length !== 12 || data.length < 16) fail();
  const plain = new Uint8Array(
    await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv,
        additionalData: enc.encode(JSON.stringify(header(h.salt as string, h.iv as string))),
        tagLength: 128
      },
      await key(passphrase, salt),
      data
    )
  );
  try {
    const snapshot:unknown = JSON.parse(dec.decode(plain));
    validateSnapshot(snapshot);
    return snapshot;
  } finally {
    plain.fill(0);
  }
}
export const maxBackupFileBytes = MAX_FILE;

export type BackupSummary=ReturnType<typeof validateSnapshot>;
