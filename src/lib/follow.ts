/**
 * A module-level name for a list or record worked out from something the app can switch while it
 * runs (the Company model, the Skin). It reads like the value itself, but each use checks what the
 * app runs on now (`on()`, compared item by item) and works the value out again after a switch; a
 * plain constant would keep what the module first loaded with. Read-only: writing to it throws.
 */
export function follow<T extends object>(on: () => readonly unknown[], read: () => T): T {
  let seen: readonly unknown[] | null = null;
  let value: T | undefined;
  const now = (): T => {
    const keys = on();
    if (!seen || keys.length !== seen.length || keys.some((k, i) => k !== seen![i])) {
      value = read();
      seen = keys;
    }
    return value!;
  };
  const target = (Array.isArray(now()) ? [] : {}) as T;
  return new Proxy(target, {
    get: (_, key) => {
      const v = now();
      const x: unknown = Reflect.get(v, key, v);
      return typeof x === "function" ? x.bind(v) : x;
    },
    has: (_, key) => Reflect.has(now(), key),
    ownKeys: () => Reflect.ownKeys(now()),
    getOwnPropertyDescriptor: (_, key) => Reflect.getOwnPropertyDescriptor(now(), key),
    set: () => false,
    defineProperty: () => false,
    deleteProperty: () => false,
  });
}
