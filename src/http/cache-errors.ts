export class NexoraCacheMissError extends Error {
  /** Full cache key. It is non-enumerable so that error reporters do not serialize it. */
  declare readonly key: string;

  constructor(key: string) {
    super(`No valid cache entry for ${describeKey(key)}`);
    this.name = "NexoraCacheMissError";
    Object.defineProperty(this, "key", { value: key });
  }
}

/** Describes a key without query strings, URL credentials or custom key contents. */
function describeKey(key: string): string {
  try {
    const [method, url] = JSON.parse(key) as [unknown, unknown];
    if (typeof method === "string" && typeof url === "string") {
      const { origin, pathname } = new URL(url);
      return `${method} ${origin}${pathname}`;
    }
  } catch {
    // A custom key: its contents are unknown, so none of it is repeated.
  }
  return "a custom key";
}
