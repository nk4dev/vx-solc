"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.VXCompiler = exports.EIP3860_MAX_INITCODE_SIZE = exports.EIP170_MAX_CODE_SIZE = void 0;
exports.formatSizeReport = formatSizeReport;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const cache_1 = require("./cache");
const lexer_1 = require("./lexer");
const resolver_1 = require("./resolver");
const solc_manager_1 = require("./solc-manager");
const typegen_1 = require("./typegen");
exports.EIP170_MAX_CODE_SIZE = 24576;
exports.EIP3860_MAX_INITCODE_SIZE = 49152;
function hexByteLength(hex) {
    const clean = hex.startsWith('0x') ? hex.slice(2) : hex;
    return clean.length / 2;
}
function formatSizeReport(artifacts) {
    if (artifacts.length === 0)
        return 'No contracts compiled.';
    const lines = ['Contract Size Report (EIP-170 limit: 24,576 B):'];
    for (const a of artifacts) {
        const deployed = a.sizes?.deployedBytecodeBytes ?? hexByteLength(a.deployedBytecode);
        const init = a.sizes?.bytecodeBytes ?? hexByteLength(a.bytecode);
        const pct = ((deployed / exports.EIP170_MAX_CODE_SIZE) * 100).toFixed(1);
        const warn = deployed > exports.EIP170_MAX_CODE_SIZE ? ' [EXCEEDS EIP-170]' : '';
        lines.push(`  - ${a.contractName}: deployed ${deployed} B (${pct}%), init ${init} B${warn}`);
    }
    return lines.join('\n');
}
class VXCompiler {
    constructor(backend) {
        this.backend = backend;
    }
    getDefaultBackend() {
        if (this.backend)
            return this.backend;
        try {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const solc = require('solc');
            return solc;
        }
        catch (err) {
            throw new Error(`VXC: solc backend is not available. Please install solc. (${err})`);
        }
    }
    resolveTargetEntries(opts) {
        if (opts.entries && opts.entries.length > 0)
            return opts.entries;
        if (opts.entry)
            return [opts.entry];
        throw new Error('VXC: missing entry or entries to compile');
    }
    collectPragmas(graph) {
        const allPragmas = [];
        let entryPragma = null;
        for (const src of graph.values()) {
            const p = (0, lexer_1.extractPragmaVersion)(src.tokens);
            if (p) {
                if (entryPragma === null)
                    entryPragma = p;
                allPragmas.push(p);
            }
        }
        return { entryPragma, allPragmas };
    }
    prepareCompilation(opts) {
        const basePath = path.resolve(opts.basePath ?? process.cwd());
        const targetEntries = this.resolveTargetEntries(opts);
        const resolver = new resolver_1.ImportResolver({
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
        const sources = {};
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
        const standardJson = {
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
    executeWithBackend(opts, backend, prepared, startedAt) {
        const { basePath, graph, entryPragma, standardJson } = prepared;
        const backendVersion = backend.version ? backend.version() : 'solc';
        const cacheEnabled = opts.cache === true;
        const cacheDir = opts.cacheDir
            ? path.resolve(basePath, opts.cacheDir)
            : path.join(basePath, '.vxc-cache');
        const buildCache = cacheEnabled ? new cache_1.BuildCache(cacheDir) : null;
        const cacheKey = buildCache
            ? buildCache.computeKey({
                backendVersion,
                settings: standardJson.settings,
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
        const out = JSON.parse(raw);
        const errors = (out.errors ?? []).map((e) => ({
            severity: e.severity,
            message: e.formattedMessage ?? e.message,
            formattedMessage: e.formattedMessage,
            sourceLocation: e.sourceLocation,
        }));
        const artifacts = [];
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
                const exceedsLimit = deployedBytecodeBytes > exports.EIP170_MAX_CODE_SIZE;
                const exceedsInitcodeLimit = bytecodeBytes > exports.EIP3860_MAX_INITCODE_SIZE;
                if (opts.sizeWarning !== false && exceedsLimit) {
                    errors.push({
                        severity: 'warning',
                        code: 'EIP170_SIZE_LIMIT',
                        message: `Contract "${name}" (${sourcePath}) deployed bytecode is ${deployedBytecodeBytes} bytes, exceeding the EIP-170 limit of ${exports.EIP170_MAX_CODE_SIZE} bytes.`,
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
                        limitBytes: exports.EIP170_MAX_CODE_SIZE,
                        exceedsLimit,
                        initcodeLimitBytes: exports.EIP3860_MAX_INITCODE_SIZE,
                        exceedsInitcodeLimit,
                    },
                });
            }
        }
        const result = {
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
    emitOutputs(opts, basePath, result, srcs, standardJson) {
        const hasError = result.errors.some((e) => e.severity === 'error');
        if (hasError)
            return;
        if (opts.emitArtifacts !== false && opts.outDir) {
            this.writeArtifacts(opts.outDir, result.artifacts, srcs);
            if (opts.emitStandardJson) {
                fs.mkdirSync(opts.outDir, { recursive: true });
                fs.writeFileSync(path.join(opts.outDir, 'standard-input.json'), JSON.stringify(standardJson, null, 2), 'utf8');
            }
        }
        if (opts.emitTypes) {
            const typesDir = typeof opts.emitTypes === 'string'
                ? path.resolve(basePath, opts.emitTypes)
                : path.join(opts.outDir ?? path.join(basePath, 'artifacts/vxc'), 'types');
            result.generatedTypes = (0, typegen_1.emitTypeDefinitions)(result.artifacts, typesDir);
        }
    }
    compile(opts) {
        const startedAt = Date.now();
        const prepared = this.prepareCompilation(opts);
        let backend;
        if (this.backend) {
            backend = this.backend;
        }
        else if (opts.solcVersion) {
            const mgr = new solc_manager_1.SolcVersionManager({
                cacheDir: opts.solcCacheDir,
                autoDownload: opts.autoDownloadSolc,
            });
            const resolved = mgr.resolveSync({
                version: opts.solcVersion,
                pragmas: prepared.allPragmas,
            });
            backend = resolved ? resolved.backend : this.getDefaultBackend();
        }
        else {
            backend = this.getDefaultBackend();
        }
        return this.executeWithBackend(opts, backend, prepared, startedAt);
    }
    async compileAsync(opts) {
        const startedAt = Date.now();
        const prepared = this.prepareCompilation(opts);
        let backend;
        if (this.backend) {
            backend = this.backend;
        }
        else if (opts.solcVersion) {
            const mgr = new solc_manager_1.SolcVersionManager({
                cacheDir: opts.solcCacheDir,
                autoDownload: opts.autoDownloadSolc,
            });
            const resolved = await mgr.resolve({
                version: opts.solcVersion,
                pragmas: prepared.allPragmas,
            });
            backend = resolved.backend;
        }
        else {
            backend = this.getDefaultBackend();
        }
        return this.executeWithBackend(opts, backend, prepared, startedAt);
    }
    writeArtifacts(outDir, artifacts, srcs) {
        fs.mkdirSync(outDir, { recursive: true });
        const nameCounts = new Map();
        for (const a of artifacts) {
            nameCounts.set(a.contractName, (nameCounts.get(a.contractName) ?? 0) + 1);
        }
        const contractEntries = [];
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
exports.VXCompiler = VXCompiler;
