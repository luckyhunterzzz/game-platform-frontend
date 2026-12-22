const TTL_MS = 30_000;

let cached: { scope: string; expires: number; request: Promise<unknown> } | undefined;

export function invalidateHeroDictionaries() {
  cached = undefined;
}

export function loadHeroDictionaries<T>(scope: string, load: () => Promise<T>): Promise<T> {
  if (cached?.scope === scope && cached.expires > Date.now()) {
    return cached.request as Promise<T>;
  }

  const request = load().catch((error) => {
    if (cached?.request === request) invalidateHeroDictionaries();
    throw error;
  });
  cached = { scope, expires: Date.now() + TTL_MS, request };
  return request;
}
