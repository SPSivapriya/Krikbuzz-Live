// Share concurrent database reads without extending the lifetime of stale data.
export function coalesce(fn, ttl = 0, max = 256) {
  const entries = new Map();
  return (...args) => {
    const k = JSON.stringify(args),
      now = Date.now(),
      prev = entries.get(k);
    if (prev && (prev.pending || prev.until > now)) return prev.promise;
    if (prev) entries.delete(k);
    if (entries.size >= max) {
      const expired = [...entries].find(([, v]) => !v.pending);
      if (expired) entries.delete(expired[0]);
      else return Promise.resolve().then(() => fn(...args));
    }
    const entry = { pending: true, until: 0 };
    const task = Promise.resolve()
      .then(() => fn(...args))
      .then(
        (value) => {
          entry.pending = false;
          entry.until = Date.now() + ttl;
          if (!ttl && entries.get(k) === entry) entries.delete(k);
          return value;
        },
        (error) => {
          if (entries.get(k) === entry) entries.delete(k);
          throw error;
        },
      );
    entry.promise = task;
    entries.set(k, entry);
    return task;
  };
}
