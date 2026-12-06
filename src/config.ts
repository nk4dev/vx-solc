import * as fs from 'fs';
import { createRequire } from 'node:module';
import * as path from 'path';

export interface VxcConfig {
  entry?: string;
  entries?: string[];
  exclude?: string[];
  outDir?: string;
  basePath?: string;
  optimizer?: { enabled: boolean; runs?: number };
  evmVersion?: string;
  viaIR?: boolean;
  remappings?: Record<string, string>;
  autoRemappings?: boolean;
  includePaths?: string[];
  metadata?: boolean;
  solcVersion?: string;
  solcCacheDir?: string;
  autoDownloadSolc?: boolean;
  cache?: boolean;
  cacheDir?: string;
  gasEstimates?: boolean;
  storageLayout?: boolean;
  emitStandardJson?: boolean;
  emitTypes?: boolean | string;
  sizeWarning?: boolean;
}

const nodeRequire =
  typeof require === 'function'
    ? require
    : createRequire(path.join(process.cwd(), 'package.json'));

function loadJsModule(filePath: string): unknown {
  const resolved = path.resolve(filePath);
  if (nodeRequire.cache && resolved in nodeRequire.cache) {
    delete nodeRequire.cache[resolved];
  }
  let exported = nodeRequire(resolved) as unknown;
  if (exported && typeof exported === 'object' && 'default' in exported) {
    exported = (exported as { default: unknown }).default;
  }
  if (typeof exported === 'function') {
    exported = (exported as () => unknown)();
  }
  return exported;
}

export function loadVxcConfig(
  basePath: string = process.cwd(),
  explicitPath?: string
): VxcConfig | null {
  const base = path.resolve(basePath);
  const candidates = explicitPath
    ? [path.resolve(base, explicitPath)]
    : [
        path.join(base, 'vx.config.js'),
        path.join(base, 'vx.config.json'),
        path.join(base, 'vxc.config.json'),
      ];

  let found: string | undefined;
  for (const c of candidates) {
    if (fs.existsSync(c)) {
      found = c;
      break;
    }
  }
  if (!found) return null;

  let parsed: unknown;
  if (found.endsWith('.js') || found.endsWith('.cjs')) {
    parsed = loadJsModule(found);
  } else {
    parsed = JSON.parse(fs.readFileSync(found, 'utf8'));
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }

  const obj = parsed as Record<string, unknown>;
  if (found.endsWith('vxc.config.json') && !('compiler' in obj) && !('compile' in obj)) {
    return obj as VxcConfig;
  }

  const section = obj.compiler ?? obj.compile;
  if (!section || typeof section !== 'object' || Array.isArray(section)) {
    return null;
  }
  return section as VxcConfig;
}
