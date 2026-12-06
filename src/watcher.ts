import * as fs from 'fs';
import * as path from 'path';
import type { CompileOptions, CompileResult, VXCompiler } from './compiler';

export interface WatchOptions {
  debounceMs?: number;
  onCompile?: (result: CompileResult, changedFile?: string) => void;
  onError?: (err: unknown) => void;
}

export interface CompileWatcher {
  close(): void;
}

export function watchCompile(
  compiler: VXCompiler,
  opts: CompileOptions & WatchOptions
): CompileWatcher {
  const basePath = path.resolve(opts.basePath ?? process.cwd());
  const debounceMs = opts.debounceMs ?? 200;
  const watchers = new Map<string, fs.FSWatcher>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let closed = false;
  let running = false;
  let pendingFile: string | undefined;

  const ensureWatchDir = (dir: string) => {
    const absDir = path.resolve(dir);
    if (watchers.has(absDir) || !fs.existsSync(absDir)) return;
    try {
      const w = fs.watch(absDir, (_eventType, filename) => {
        if (closed) return;
        const name = filename ? String(filename) : '';
        if (name && !name.endsWith('.sol') && name !== 'remappings.txt') {
          return;
        }
        pendingFile = name ? path.join(absDir, name) : absDir;
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          void runBuild(pendingFile);
        }, debounceMs);
      });
      watchers.set(absDir, w);
    } catch {
      // Ignore unwatchable directories
    }
  };

  const syncWatchedDirs = (sources: string[]) => {
    ensureWatchDir(basePath);
    for (const src of sources) {
      const abs = path.isAbsolute(src) ? src : path.resolve(basePath, src);
      ensureWatchDir(path.dirname(abs));
    }
    const entries = opts.entries ?? (opts.entry ? [opts.entry] : []);
    for (const e of entries) {
      if (!e.includes('*') && !e.includes('?')) {
        const abs = path.resolve(basePath, e);
        if (fs.existsSync(abs)) {
          const stat = fs.statSync(abs);
          ensureWatchDir(stat.isDirectory() ? abs : path.dirname(abs));
        }
      }
    }
  };

  const runBuild = async (changedFile?: string) => {
    if (closed || running) return;
    running = true;
    try {
      const result = await compiler.compileAsync(opts);
      syncWatchedDirs(result.sources);
      opts.onCompile?.(result, changedFile);
    } catch (err) {
      opts.onError?.(err);
    } finally {
      running = false;
    }
  };

  syncWatchedDirs([]);
  void runBuild(undefined);

  return {
    close() {
      closed = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      for (const w of watchers.values()) {
        w.close();
      }
      watchers.clear();
    },
  };
}
