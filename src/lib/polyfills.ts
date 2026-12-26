/** What the game and the wallet code use that phones from before 2023 don't have. */
type Loose = Record<string, unknown>;

const add = (target: unknown, name: string, value: unknown): void => {
  if (target && !(name in (target as object))) Object.defineProperty(target, name, { value, configurable: true, writable: true });
};

function at(this: ArrayLike<unknown>, index: number): unknown {
  const i = Math.trunc(index) || 0;
  return this[i < 0 ? this.length + i : i];
}
for (const kind of [Array, String, Object.getPrototypeOf(Int8Array)]) add(kind.prototype, 'at', at);

add(Object, 'hasOwn', (o: object, key: PropertyKey) => Object.prototype.hasOwnProperty.call(o, key));
add(Array.prototype, 'findLast', function (this: unknown[], test: (v: unknown, i: number, all: unknown[]) => unknown) {
  for (let i = this.length - 1; i >= 0; i--) if (test(this[i], i, this)) return this[i];
  return undefined;
});
add(Array.prototype, 'toSorted', function (this: unknown[], by?: (a: unknown, b: unknown) => number) {
  return [...this].sort(by);
});
add(Array.prototype, 'toReversed', function (this: unknown[]) {
  return [...this].reverse();
});
add(String.prototype, 'replaceAll', function (this: string, find: string | RegExp, to: string) {
  if (find instanceof RegExp) return this.replace(find, to);
  return this.replace(new RegExp(String(find).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), to);
});
add(Promise, 'withResolvers', () => {
  const out: Loose = {};
  out.promise = new Promise((resolve, reject) => Object.assign(out, { resolve, reject }));
  return out;
});
add(Promise, 'any', (items: Iterable<unknown>) => {
  const all = [...items].map((p) => Promise.resolve(p));
  return new Promise((resolve, reject) => {
    let left = all.length;
    if (!left) reject(new Error('All promises were rejected'));
    for (const p of all) p.then(resolve, () => --left || reject(new Error('All promises were rejected')));
  });
});

const copy = (value: unknown, seen = new Map<object, unknown>()): unknown => {
  if (typeof value !== 'object' || value === null) return value;
  if (seen.has(value)) return seen.get(value);
  if (value instanceof Date) return new Date(value);
  if (value instanceof ArrayBuffer) return value.slice(0);
  if (ArrayBuffer.isView(value)) return (value as Uint8Array).slice();
  const out: unknown = Array.isArray(value) ? [] : value instanceof Map ? new Map() : value instanceof Set ? new Set() : {};
  seen.set(value, out);
  if (value instanceof Map) value.forEach((v, k) => (out as Map<unknown, unknown>).set(copy(k, seen), copy(v, seen)));
  else if (value instanceof Set) value.forEach((v) => (out as Set<unknown>).add(copy(v, seen)));
  else for (const key of Object.keys(value)) (out as Loose)[key] = copy((value as Loose)[key], seen);
  return out;
};
add(globalThis, 'structuredClone', (value: unknown) => copy(value));

if (globalThis.crypto) {
  add(crypto, 'randomUUID', () => {
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    const hex = Array.from(b, (n) => n.toString(16).padStart(2, '0')).join('');
    return hex.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
  });
}

if (globalThis.AbortSignal) {
  add(AbortSignal, 'timeout', (ms: number) => {
    const c = new AbortController();
    setTimeout(() => c.abort(), ms);
    return c.signal;
  });
  add(AbortSignal, 'any', (signals: Iterable<AbortSignal>) => {
    const c = new AbortController();
    for (const s of signals) {
      if (s.aborted) c.abort();
      else s.addEventListener('abort', () => c.abort(), { once: true });
    }
    return c.signal;
  });
  add(AbortSignal.prototype, 'throwIfAborted', function (this: AbortSignal) {
    if (this.aborted) throw new DOMException('This operation was aborted', 'AbortError');
  });
}

// Private windows and in-app browsers can block storage; the game then remembers only until it is closed
for (const name of ['localStorage', 'sessionStorage'] as const) {
  try {
    window[name].setItem('frosti_probe', '1');
    window[name].removeItem('frosti_probe');
  } catch {
    const held = new Map<string, string>();
    const memory: Storage = {
      get length() {
        return held.size;
      },
      key: (i) => [...held.keys()][i] ?? null,
      getItem: (k) => held.get(String(k)) ?? null,
      setItem: (k, v) => void held.set(String(k), String(v)),
      removeItem: (k) => void held.delete(String(k)),
      clear: () => held.clear(),
    };
    try {
      Object.defineProperty(window, name, { value: memory, configurable: true });
    } catch {
      // Nothing more to try; the screen guard still offers a reload
    }
  }
}

export {};
