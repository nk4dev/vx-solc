import * as fs from 'fs';
import * as path from 'path';
import { BuildCache } from './cache';
import { extractPragmaVersion } from './lexer';
import { ImportResolver, ResolvedSource } from './resolver';
import { SolcVersionManager } from './solc-manager';
import { emitTypeDefinitions } from './typegen';

export const EIP170_MAX_CODE_SIZE = 24576;
export const EIP3860_MAX_INITCODE_SIZE = 49152;

export type SolcBackend = {
  compile(input: string): string;
  version?(): string;
};

export interface CompileOptions {
  entry?: string;
  entries?: string[];
  exclude?: string[];
  basePath?: string;
  outDir?: string;
  optimizer?: { enabled: boolean; runs?: number };
  evmVersion?: string;
  viaIR?: boolean;
  remappings?: Record<string, string>;
  autoRemappings?: boolean;
  includePaths?: string[];
  emitArtifacts?: boolean;
  metadata?: boolean;
  solcVersion?: string;
  solcCacheDir?: string;
  autoDownloadSolc?: boolean;
  cache?: boolean;
  cacheDir?: string;
  force?: boolean;
  gasEstimates?: boolean;
  storageLayout?: boolean;
  emitStandardJson?: boolean;
  emitTypes?: boolean | string;
  sizeWarning?: boolean;
}

export interface ContractSizeInfo {
  bytecodeBytes: number;
  deployedBytecodeBytes: number;
  limitBytes: number;
  exceedsLimit: boolean;
  initcodeLimitBytes: number;
  exceedsInitcodeLimit: boolean;
}

export interface ContractArtifact {
  contractName: string;
  sourcePath: string;
  abi: unknown[];
  bytecode: string;
  deployedBytecode: string;
  compiler: { name: 'vxc'; backend: string; pragma: string | null };
  metadata?: string;
  gasEstimates?: unknown;
  storageLayout?: unknown;
  sizes?: ContractSizeInfo;
}

export interface CompileError {
  severity: string;
  message: string;
  formattedMessage?: string;
  sourceLocation?: unknown;
  code?: string;
}

export interface CompileResult {
  artifacts: ContractArtifact[];
  errors: CompileError[];
  sources: string[];
  cached?: boolean;
  solcVersion?: string;
  durationMs?: number;
  standardJsonInput?: Record<string, unknown>;
  generatedTypes?: string[];
}

interface SolcContractOutput {
  abi?: unknown[];
  evm?: {
    bytecode?: { object?: string };
    deployedBytecode?: { object?: string };
    gasEstimates?: unknown;
  };
  metadata?: string;
  storageLayout?: unknown;
}

function hexByteLength(hex: string): number {
  const clean = hex.startsWith('0x') ? hex.slice(2) : hex;
  return clean.length / 2;
}

export function formatSizeReport(artifacts: ContractArtifact[]): string {
  if (artifacts.length === 0) return 'No contracts compiled.';
  const lines = ['Contract Size Report (EIP-170 limit: 24,576 B):'];
  for (const a of artifacts) {
    const deployed = a.sizes?.deployedBytecodeBytes ?? hexByteLength(a.deployedBytecode);
    const init = a.sizes?.bytecodeBytes ?? hexByteLength(a.bytecode);
    const pct = ((deployed / EIP170_MAX_CODE_SIZE) * 100).toFixed(1);
    const warn = deployed > EIP170_MAX_CODE_SIZE ? ' [EXCEEDS EIP-170]' : '';
    lines.push(`  - ${a.contractName}: deployed ${deployed} B (${pct}%), init ${init} B${warn}`);
  }
  return lines.join('\n');
}

export class VXCompiler {
  constructor(private backend?: SolcBackend) {}

  private getDefaultBackend(): SolcBackend {
    if (this.backend) return this.backend;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const solc = require('solc') as SolcBackend;
      return solc;
    } catch (err) {
      throw new Error(`VXC: solc backend is not available. Please install solc. (${err})`);
    }
  }

  private resolveTargetEntries(opts: CompileOptions): string[] {
    if (opts.entries && opts.entries.length > 0) return opts.entries;
    if (opts.entry) return [opts.entry];
    throw new Error('VXC: missing entry or entries to compile');
  }

  private collectPragmas(graph: Map<string, ResolvedSource>): {
    entryPragma: string | null;
    allPragmas: string[];
  } {
    const allPragmas: string[] = [];
    let entryPragma: string | null = null;
    for (const src of graph.values()) {
      const p = extractPragmaVersion(src.tokens);
      if (p) {
        if (entryPragma === null) entryPragma = p;
        allPragmas.push(p);
      }
    }
    return { entryPragma, allPragmas };
  }

  private prepareCompilation(opts: CompileOptions) {
    const basePath = path.resolve(opts.basePath ?? process.cwd());
    const targetEntries = this.resolveTargetEntries(opts);
    const resolver = new ImportResolver({
      basePath,
      remappings: opts.remappings,
      includePaths: opts.includePaths,
      autoRemappings: opts.autoRemappings,
      exclude: opts.exclude,
    });

    const graph = resolver.resolveGraphMany(targetEntries, opts.exclude);
    if (graph.size === 0) {
      throw new Error(`VXC: no Solidity sources found for ${targetEntries.join(', ')}`);
    }

    const { entryPragma, allPragmas } = this.collectPragmas(graph);
    const sources: Record<string, { content: string }> = {};
    for (const [vp, src] of graph) {
      sources[vp] = { content: src.content };
    }

    const effectiveRemappings = resolver.getEffectiveRemappings();
    const remappingList = Object.entries(effectiveRemappings).map(([k, v]) => `${k}=${v}`);

    const outputSelection = [
      'abi',
      'evm.bytecode.object',
      'evm.deployedBytecode.object',
      ...(opts.metadata ? ['metadata'] : []),
      ...(opts.gasEstimates ? ['evm.gasEstimates'] : []),
      ...(opts.storageLayout ? ['storageLayout'] : []),
    ];

    const standardJson: Record<string, unknown> = {
      language: 'Solidity',
      sources,
      settings: {
        optimizer: opts.optimizer ?? { enabled: false, runs: 200 },
        evmVersion: opts.evmVersion,
        ...(opts.viaIR !== undefined ? { viaIR: opts.viaIR } : {}),
        outputSelection: {
          '*': {
            '*': outputSelection,
          },
        },
        ...(remappingList.length > 0 ? { remappings: remappingList } : {}),
      },
    };

    return { basePath, graph, entryPragma, allPragmas, standardJson };
  }

  private executeWithBackend(
    opts: CompileOptions,
    backend: SolcBackend,
    prepared: ReturnType<VXCompiler['prepareCompilation']>,
    startedAt: number
  ): CompileResult {
    const { basePath, graph, entryPragma, standardJson } = prepared;
    const backendVersion = backend.version ? backend.version() : 'solc';

    const cacheEnabled = opts.cache === true;
    const cacheDir = opts.cacheDir
      ? path.resolve(basePath, opts.cacheDir)
      : path.join(basePath, '.vxc-cache');
    const buildCache = cacheEnabled ? new BuildCache<CompileResult>(cacheDir) : null;
    const cacheKey = buildCache
      ? buildCache.computeKey({
          backendVersion,
          settings: standardJson.settings as Record<string, unknown>,
          sources: [...graph.values()].map((s) => ({
            virtualPath: s.virtualPath,
            content: s.content,
          })),
        })
      : null;

    if (buildCache && cacheKey && !opts.force) {
      const hit = buildCache.get(cacheKey);
      if (hit) {
        this.emitOutputs(opts, basePath, hit, [...graph.values()], standardJson);
        return {
          ...hit,
          cached: true,
          durationMs: Date.now() - startedAt,
        };
      }
    }

    const raw = backend.compile(JSON.stringify(standardJson));
    const out = JSON.parse(raw) as {
      errors?: Array<{
        severity: string;
        formattedMessage?: string;
        message: string;
        sourceLocation?: unknown;
      }>;
      contracts?: Record<string, Record<string, SolcContractOutput>>;
    };

    const errors: CompileError[] = (out.errors ?? []).map((e) => ({
      severity: e.severity,
      message: e.formattedMessage ?? e.message,
      formattedMessage: e.formattedMessage,
      sourceLocation: e.sourceLocation,
    }));

    const artifacts: ContractArtifact[] = [];
    const contracts = out.contracts ?? {};

    for (const [sourcePath, perSource] of Object.entries(contracts)) {
      for (const [name, c] of Object.entries(perSource)) {
        const rawBytecode = c?.evm?.bytecode?.object ?? '';
        const rawDeployed = c?.evm?.deployedBytecode?.object ?? '';
        const bytecode = rawBytecode
          ? rawBytecode.startsWith('0x')
            ? rawBytecode
            : '0x' + rawBytecode
          : '0x';
        const deployedBytecode = rawDeployed
          ? rawDeployed.startsWith('0x')
            ? rawDeployed
            : '0x' + rawDeployed
          : '0x';

        const bytecodeBytes = hexByteLength(bytecode);
        const deployedBytecodeBytes = hexByteLength(deployedBytecode);
        const exceedsLimit = deployedBytecodeBytes > EIP170_MAX_CODE_SIZE;
        const exceedsInitcodeLimit = bytecodeBytes > EIP3860_MAX_INITCODE_SIZE;

        if (opts.sizeWarning !== false && exceedsLimit) {
          errors.push({
            severity: 'warning',
            code: 'EIP170_SIZE_LIMIT',
            message: `Contract "${name}" (${sourcePath}) deployed bytecode is ${deployedBytecodeBytes} bytes, exceeding the EIP-170 limit of ${EIP170_MAX_CODE_SIZE} bytes.`,
          });
        }

        artifacts.push({
          contractName: name,
          sourcePath,
          abi: c?.abi ?? [],
          bytecode,
          deployedBytecode,
          compiler: {
            name: 'vxc',
            backend: backendVersion,
            pragma: entryPragma,
          },
          ...(opts.metadata && c?.metadata ? { metadata: c.metadata } : {}),
          ...(opts.gasEstimates && c?.evm?.gasEstimates
            ? { gasEstimates: c.evm.gasEstimates }
            : {}),
          ...(opts.storageLayout && c?.storageLayout ? { storageLayout: c.storageLayout } : {}),
          sizes: {
            bytecodeBytes,
            deployedBytecodeBytes,
            limitBytes: EIP170_MAX_CODE_SIZE,
            exceedsLimit,
            initcodeLimitBytes: EIP3860_MAX_INITCODE_SIZE,
            exceedsInitcodeLimit,
          },
        });
      }
    }

    const result: CompileResult = {
      artifacts,
      errors,
      sources: [...graph.keys()],
      cached: false,
      solcVersion: backendVersion,
      durationMs: Date.now() - startedAt,
      ...(opts.emitStandardJson ? { standardJsonInput: standardJson } : {}),
    };

    const hasError = errors.some((e) => e.severity === 'error');
    if (!hasError) {
      this.emitOutputs(opts, basePath, result, [...graph.values()], standardJson);
      if (buildCache && cacheKey) {
        buildCache.set(cacheKey, result);
        buildCache.save();
      }
    }

    return result;
  }

  private emitOutputs(
    opts: CompileOptions,
    basePath: string,
    result: CompileResult,
    srcs: ResolvedSource[],
    standardJson: Record<string, unknown>
  ): void {
    const hasError = result.errors.some((e) => e.severity === 'error');
    if (hasError) return;

    if (opts.emitArtifacts !== false && opts.outDir) {
      this.writeArtifacts(opts.outDir, result.artifacts, srcs);
      if (opts.emitStandardJson) {
        fs.mkdirSync(opts.outDir, { recursive: true });
        fs.writeFileSync(
          path.join(opts.outDir, 'standard-input.json'),
          JSON.stringify(standardJson, null, 2),
          'utf8'
        );
      }
    }

    if (opts.emitTypes) {
      const typesDir =
        typeof opts.emitTypes === 'string'
          ? path.resolve(basePath, opts.emitTypes)
          : path.join(opts.outDir ?? path.join(basePath, 'artifacts/vxc'), 'types');
      result.generatedTypes = emitTypeDefinitions(result.artifacts, typesDir);
    }
  }

  compile(opts: CompileOptions): CompileResult {
    const startedAt = Date.now();
    const prepared = this.prepareCompilation(opts);

    let backend: SolcBackend;
    if (this.backend) {
      backend = this.backend;
    } else if (opts.solcVersion) {
      const mgr = new SolcVersionManager({
        cacheDir: opts.solcCacheDir,
        autoDownload: opts.autoDownloadSolc,
      });
      const resolved = mgr.resolveSync({
        version: opts.solcVersion,
        pragmas: prepared.allPragmas,
      });
      backend = resolved ? resolved.backend : this.getDefaultBackend();
    } else {
      backend = this.getDefaultBackend();
    }

    return this.executeWithBackend(opts, backend, prepared, startedAt);
  }

  async compileAsync(opts: CompileOptions): Promise<CompileResult> {
    const startedAt = Date.now();
    const prepared = this.prepareCompilation(opts);

    let backend: SolcBackend;
    if (this.backend) {
      backend = this.backend;
    } else if (opts.solcVersion) {
      const mgr = new SolcVersionManager({
        cacheDir: opts.solcCacheDir,
        autoDownload: opts.autoDownloadSolc,
      });
      const resolved = await mgr.resolve({
        version: opts.solcVersion,
        pragmas: prepared.allPragmas,
      });
      backend = resolved.backend;
    } else {
      backend = this.getDefaultBackend();
    }

    return this.executeWithBackend(opts, backend, prepared, startedAt);
  }

  private writeArtifacts(
    outDir: string,
    artifacts: ContractArtifact[],
    srcs: ResolvedSource[]
  ): void {
    fs.mkdirSync(outDir, { recursive: true });
    const nameCounts = new Map<string, number>();
    for (const a of artifacts) {
      nameCounts.set(a.contractName, (nameCounts.get(a.contractName) ?? 0) + 1);
    }

    const contractEntries: Array<{ name: string; source: string; artifact: string }> = [];
    for (const a of artifacts) {
      const hasDuplicate = (nameCounts.get(a.contractName) ?? 0) > 1;
      const safeSource = a.sourcePath.replace(/[^a-zA-Z0-9._-]/g, '_');
      const fileName = hasDuplicate
        ? `${safeSource}_${a.contractName}.json`
        : `${a.contractName}.json`;
      const file = path.join(outDir, fileName);
      fs.writeFileSync(file, JSON.stringify(a, null, 2));
      contractEntries.push({
        name: a.contractName,
        source: a.sourcePath,
        artifact: fileName,
      });
    }
    const manifest = {
      compiler: 'vxc',
      generatedAt: new Date().toISOString(),
      sources: srcs.map((s) => s.virtualPath),
      contracts: contractEntries,
    };
    fs.writeFileSync(path.join(outDir, 'vxc.manifest.json'), JSON.stringify(manifest, null, 2));
  }
}
