import { createHash } from 'node:crypto';
import * as fs from 'fs';
import * as path from 'path';

export interface CacheKeyParams {
  backendVersion: string;
  settings: Record<string, unknown>;
  sources: Array<{ virtualPath: string; content: string }>;
}

export interface CachedCompileEntry<TResult = unknown> {
  key: string;
  createdAt: string;
  result: TResult;
}

interface CacheStore<TResult = unknown> {
  version: number;
  entries: Record<string, CachedCompileEntry<TResult>>;
}

function sha256(data: string): string {
  return createHash('sha256').update(data, 'utf8').digest('hex');
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }
  if (value && typeof value === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const k of Object.keys(value as Record<string, unknown>).sort()) {
      const v = (value as Record<string, unknown>)[k];
      if (v !== undefined) {
        sorted[k] = canonicalize(v);
      }
    }
    return sorted;
  }
  return value;
}

export class BuildCache<TResult = unknown> {
  private readonly cacheFile: string;
  private store: CacheStore<TResult>;

  constructor(cacheDir: string) {
    this.cacheFile = path.join(path.resolve(cacheDir), 'vxc-cache.json');
    this.store = this.load();
  }

  private load(): CacheStore<TResult> {
    if (!fs.existsSync(this.cacheFile)) {
      return { version: 1, entries: {} };
    }
    try {
      const raw = fs.readFileSync(this.cacheFile, 'utf8');
      const parsed = JSON.parse(raw) as CacheStore<TResult>;
      if (parsed && parsed.version === 1 && parsed.entries && typeof parsed.entries === 'object') {
        return parsed;
      }
    } catch {
      // Corrupted cache — treat as empty
    }
    return { version: 1, entries: {} };
  }

  computeKey(params: CacheKeyParams): string {
    const sortedSources = [...params.sources]
      .sort((a, b) => a.virtualPath.localeCompare(b.virtualPath))
      .map((s) => [s.virtualPath, sha256(s.content)]);

    const payload = JSON.stringify({
      backendVersion: params.backendVersion,
      settings: canonicalize(params.settings),
      sources: sortedSources,
    });
    return sha256(payload);
  }

  get(key: string): TResult | null {
    const entry = this.store.entries[key];
    return entry ? entry.result : null;
  }

  set(key: string, result: TResult): void {
    this.store.entries[key] = {
      key,
      createdAt: new Date().toISOString(),
      result,
    };
  }

  save(): void {
    const dir = path.dirname(this.cacheFile);
    fs.mkdirSync(dir, { recursive: true });
    const tmp = `${this.cacheFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.store, null, 2), 'utf8');
    fs.renameSync(tmp, this.cacheFile);
  }

  clear(): void {
    this.store = { version: 1, entries: {} };
    if (fs.existsSync(this.cacheFile)) {
      fs.rmSync(this.cacheFile, { force: true });
    }
  }
}
