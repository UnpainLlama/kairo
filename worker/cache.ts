// Provider-neutral short-lived response cache for platform services such as Movies.
export interface ResponseCache {
  get<T>(key: string): Promise<T | null>;
  put(key: string, value: unknown, ttlSeconds: number): Promise<void>;
}
export class MemoryCache implements ResponseCache {
  private store = new Map<string, { value: unknown; expires: number }>();
  constructor(private now: () => number = Date.now) {}
  async get<T>(key: string): Promise<T | null> {
    const hit = this.store.get(key);
    if (!hit) return null;
    if (hit.expires <= this.now()) { this.store.delete(key); return null; }
    return hit.value as T;
  }
  async put(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    this.store.set(key, { value, expires: this.now() + ttlSeconds * 1000 });
  }
}
export interface KvLike {
  get(key: string, type: 'json'): Promise<unknown>;
  put(key: string, value: string, options: { expirationTtl: number }): Promise<void>;
}
export class KvCache implements ResponseCache {
  constructor(private kv: KvLike, private prefix = 'kairo:') {}
  async get<T>(key: string): Promise<T | null> {
    try { return ((await this.kv.get(this.prefix + key, 'json')) as T | null) ?? null; } catch { return null; }
  }
  async put(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    try { await this.kv.put(this.prefix + key, JSON.stringify(value), { expirationTtl: Math.max(60, Math.floor(ttlSeconds)) }); } catch { /* cache failure must not fail a request */ }
  }
}
export class EdgeCache implements ResponseCache {
  constructor(private cache: { match(r: Request): Promise<Response | undefined>; put(r: Request, res: Response): Promise<void> }) {}
  private req = (key: string) => new Request(`https://cache.kairo.invalid/${encodeURIComponent(key)}`);
  async get<T>(key: string): Promise<T | null> {
    try { const hit = await this.cache.match(this.req(key)); return hit ? ((await hit.json()) as T) : null; } catch { return null; }
  }
  async put(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    try { await this.cache.put(this.req(key), new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${Math.floor(ttlSeconds)}` } })); } catch { /* ignore */ }
  }
}
const memory = new MemoryCache();
export type CacheEnv = { METADATA_CACHE?: KvLike };
export function createCache(env: CacheEnv): ResponseCache {
  if (env.METADATA_CACHE) return new KvCache(env.METADATA_CACHE);
  const edge = (globalThis as { caches?: { default?: ConstructorParameters<typeof EdgeCache>[0] } }).caches?.default;
  return edge ? new EdgeCache(edge) : memory;
}
