#!/usr/bin/env node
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
exports.parseArgs = parseArgs;
exports.printHelp = printHelp;
exports.runCli = runCli;
exports.runCliAsync = runCliAsync;
const path = __importStar(require("path"));
const compiler_1 = require("./compiler");
const config_1 = require("./config");
const watcher_1 = require("./watcher");
function requireOptionValue(argv, index, flag) {
    if (index + 1 >= argv.length) {
        throw new Error(`Missing value for ${flag}`);
    }
    return argv[index + 1];
}
function addRemapping(remappings, raw, flag) {
    const eqIdx = raw.indexOf('=');
    if (eqIdx <= 0) {
        throw new Error(`Invalid remapping "${raw}" for ${flag}; expected k=v`);
    }
    const k = raw.slice(0, eqIdx);
    const v = raw.slice(eqIdx + 1);
    remappings[k] = v;
}
function parseArgs(argv) {
    const args = {
        entries: [],
        exclude: [],
        out: 'artifacts/vxc',
        optimize: false,
        runs: 200,
        viaIR: false,
        metadata: false,
        remappings: {},
        includePaths: [],
        cache: false,
        force: false,
        types: false,
        gasEstimates: false,
        storageLayout: false,
        standardJson: false,
        sizes: false,
        sizeWarning: true,
        watch: false,
        json: false,
    };
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (a === '--out' || a === '-o') {
            args.out = requireOptionValue(argv, i, a);
            i++;
        }
        else if (a === '--optimize') {
            args.optimize = true;
        }
        else if (a === '--runs') {
            const raw = requireOptionValue(argv, i, a);
            i++;
            const val = Number(raw);
            if (!Number.isInteger(val) || val < 0) {
                throw new Error(`Invalid value for --runs: "${raw}"`);
            }
            args.runs = val;
        }
        else if (a === '--evm') {
            args.evm = requireOptionValue(argv, i, a);
            i++;
        }
        else if (a === '--base') {
            args.base = requireOptionValue(argv, i, a);
            i++;
        }
        else if (a === '--via-ir') {
            args.viaIR = true;
        }
        else if (a === '--metadata') {
            args.metadata = true;
        }
        else if (a === '--include' || a === '-I') {
            args.includePaths.push(requireOptionValue(argv, i, a));
            i++;
        }
        else if (a === '--remap') {
            const raw = requireOptionValue(argv, i, a);
            i++;
            addRemapping(args.remappings, raw, a);
        }
        else if (a.startsWith('--remap=')) {
            const raw = a.slice('--remap='.length);
            addRemapping(args.remappings, raw, '--remap');
        }
        else if (a === '--exclude') {
            args.exclude.push(requireOptionValue(argv, i, a));
            i++;
        }
        else if (a === '--solc') {
            args.solc = requireOptionValue(argv, i, a);
            i++;
        }
        else if (a === '--cache') {
            args.cache = true;
        }
        else if (a === '--no-cache') {
            args.cache = false;
        }
        else if (a === '--force') {
            args.force = true;
        }
        else if (a === '--types') {
            args.types = true;
        }
        else if (a === '--types-out') {
            args.types = true;
            args.typesOut = requireOptionValue(argv, i, a);
            i++;
        }
        else if (a === '--gas-estimates') {
            args.gasEstimates = true;
        }
        else if (a === '--storage-layout') {
            args.storageLayout = true;
        }
        else if (a === '--standard-json') {
            args.standardJson = true;
        }
        else if (a === '--sizes') {
            args.sizes = true;
        }
        else if (a === '--no-size-warning') {
            args.sizeWarning = false;
        }
        else if (a === '--watch' || a === '-w') {
            args.watch = true;
        }
        else if (a === '--json') {
            args.json = true;
        }
        else if (a === '--config') {
            args.config = requireOptionValue(argv, i, a);
            i++;
        }
        else if (a.startsWith('-')) {
            throw new Error(`Unknown option: ${a}`);
        }
        else {
            if (!args.entry)
                args.entry = a;
            args.entries.push(a);
        }
    }
    return args;
}
function printHelp() {
    console.log(`vxc — VX3 custom Solidity compiler

Usage:
  vxc <entry.sol|dir|glob...> [options]

Options:
  -o, --out <dir>        Output directory for artifacts (default: artifacts/vxc)
      --optimize         Enable the optimizer (default: off)
      --runs <n>         Optimizer runs (default: 200)
      --evm <version>    Target EVM version (e.g. cancun)
      --base <dir>       Base path for import resolution (default: cwd)
      --via-ir           Compile via Yul IR pipeline (default: off)
      --metadata         Emit Solidity metadata in artifacts (default: off)
  -I, --include <dir>    Add an import search path (repeatable)
      --remap k=v        Add an import remapping (repeatable)
      --exclude <glob>   Exclude files matching glob (repeatable)
      --solc <ver|auto>  Solc version or "auto" to match pragma
      --cache            Enable incremental build cache
      --force            Ignore build cache and force recompile
      --types            Generate TypeScript ABI & type definitions
      --types-out <dir>  Output directory for generated TypeScript types
      --gas-estimates    Include EVM gas estimates in artifacts
      --storage-layout   Include contract storage layout in artifacts
      --standard-json    Emit standard-input.json for block explorer verification
      --sizes            Print contract bytecode size report (EIP-170)
      --no-size-warning  Suppress EIP-170 24KB size warnings
  -w, --watch            Watch .sol files and recompile on change
      --json             Print full compilation result as JSON
      --config <path>    Path to vx.config.js / vx.config.json / vxc.config.json
  -h, --help             Show help
`);
}
function buildCompileOptions(args) {
    const basePath = args.base ? path.resolve(args.base) : process.cwd();
    const cfg = (0, config_1.loadVxcConfig)(basePath, args.config);
    const entries = args.entries.length > 0
        ? args.entries
        : cfg?.entries && cfg.entries.length > 0
            ? cfg.entries
            : cfg?.entry
                ? [cfg.entry]
                : [];
    return {
        entry: entries[0],
        entries,
        exclude: args.exclude.length > 0 ? args.exclude : cfg?.exclude,
        basePath,
        outDir: args.out !== 'artifacts/vxc' ? args.out : (cfg?.outDir ?? args.out),
        optimizer: args.optimize
            ? { enabled: true, runs: args.runs }
            : (cfg?.optimizer ?? { enabled: false, runs: args.runs }),
        evmVersion: args.evm ?? cfg?.evmVersion,
        viaIR: args.viaIR || cfg?.viaIR,
        remappings: { ...(cfg?.remappings ?? {}), ...args.remappings },
        autoRemappings: cfg?.autoRemappings,
        includePaths: [...(cfg?.includePaths ?? []), ...args.includePaths],
        metadata: args.metadata || cfg?.metadata,
        solcVersion: args.solc ?? cfg?.solcVersion,
        solcCacheDir: cfg?.solcCacheDir,
        autoDownloadSolc: cfg?.autoDownloadSolc,
        cache: args.cache || cfg?.cache,
        cacheDir: cfg?.cacheDir,
        force: args.force,
        gasEstimates: args.gasEstimates || cfg?.gasEstimates,
        storageLayout: args.storageLayout || cfg?.storageLayout,
        emitStandardJson: args.standardJson || cfg?.emitStandardJson,
        emitTypes: args.typesOut ?? (args.types ? true : cfg?.emitTypes),
        sizeWarning: args.sizeWarning && cfg?.sizeWarning !== false,
    };
}
function runCli(argv = process.argv.slice(2)) {
    if (argv.length === 0 || argv.includes('--help') || argv.includes('-h')) {
        printHelp();
        return 0;
    }
    let args;
    try {
        args = parseArgs(argv);
    }
    catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`[error] ${msg}`);
        return 1;
    }
    const compileOpts = buildCompileOptions(args);
    if (!compileOpts.entries || compileOpts.entries.length === 0) {
        console.error('vxc: missing entry file');
        return 1;
    }
    const compiler = new compiler_1.VXCompiler();
    try {
        const result = compiler.compile(compileOpts);
        if (args.json) {
            console.log(JSON.stringify(result, null, 2));
            return result.errors.some((e) => e.severity === 'error') ? 1 : 0;
        }
        let hasError = false;
        for (const e of result.errors) {
            if (e.severity === 'error') {
                hasError = true;
                console.error(`[error] ${e.message}`);
            }
            else {
                console.warn(`[${e.severity}] ${e.message}`);
            }
        }
        if (hasError) {
            return 1;
        }
        if (args.sizes) {
            console.log((0, compiler_1.formatSizeReport)(result.artifacts));
        }
        const cacheLabel = result.cached ? ' (cached)' : '';
        console.log(`vxc: compiled ${result.artifacts.length} contract(s) from ${result.sources.length} source(s) → ${compileOpts.outDir}${cacheLabel}`);
        return 0;
    }
    catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`[error] ${msg}`);
        return 1;
    }
}
async function runCliAsync(argv = process.argv.slice(2)) {
    if (argv.length === 0 || argv.includes('--help') || argv.includes('-h')) {
        printHelp();
        return 0;
    }
    let args;
    try {
        args = parseArgs(argv);
    }
    catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`[error] ${msg}`);
        return 1;
    }
    const compileOpts = buildCompileOptions(args);
    if (!compileOpts.entries || compileOpts.entries.length === 0) {
        console.error('vxc: missing entry file');
        return 1;
    }
    const compiler = new compiler_1.VXCompiler();
    if (args.watch) {
        const watcher = (0, watcher_1.watchCompile)(compiler, {
            ...compileOpts,
            onCompile: (result, changedFile) => {
                if (changedFile) {
                    console.log(`\nvxc: change detected in ${changedFile}`);
                }
                for (const e of result.errors) {
                    const stream = e.severity === 'error' ? console.error : console.warn;
                    stream(`[${e.severity}] ${e.message}`);
                }
                if (!result.errors.some((e) => e.severity === 'error')) {
                    if (args.sizes)
                        console.log((0, compiler_1.formatSizeReport)(result.artifacts));
                    console.log(`vxc: compiled ${result.artifacts.length} contract(s) → ${compileOpts.outDir}${result.cached ? ' (cached)' : ''}`);
                }
            },
            onError: (err) => {
                console.error(`[error] ${err instanceof Error ? err.message : String(err)}`);
            },
        });
        const stop = () => {
            watcher.close();
            process.exit(0);
        };
        process.on('SIGINT', stop);
        process.on('SIGTERM', stop);
        return 0;
    }
    try {
        const result = await compiler.compileAsync(compileOpts);
        if (args.json) {
            console.log(JSON.stringify(result, null, 2));
            return result.errors.some((e) => e.severity === 'error') ? 1 : 0;
        }
        let hasError = false;
        for (const e of result.errors) {
            if (e.severity === 'error') {
                hasError = true;
                console.error(`[error] ${e.message}`);
            }
            else {
                console.warn(`[${e.severity}] ${e.message}`);
            }
        }
        if (hasError) {
            return 1;
        }
        if (args.sizes) {
            console.log((0, compiler_1.formatSizeReport)(result.artifacts));
        }
        const cacheLabel = result.cached ? ' (cached)' : '';
        console.log(`vxc: compiled ${result.artifacts.length} contract(s) from ${result.sources.length} source(s) → ${compileOpts.outDir}${cacheLabel}`);
        return 0;
    }
    catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`[error] ${msg}`);
        return 1;
    }
}
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) {
    void runCliAsync().then((code) => {
        if (code !== 0) {
            process.exit(code);
        }
    });
}
